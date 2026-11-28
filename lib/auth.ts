import { SignJWT, jwtVerify } from "jose";
import { createHash } from "node:crypto";
import { ensureSchema, getPool, USER_COLUMNS, type AppUser } from "@/lib/db";
import { authSecret } from "@/lib/env";

export const SESSION_COOKIE = "validasirekening_session";
const encoder = new TextEncoder();

function secretKey() {
  return encoder.encode(authSecret());
}

export async function makeSession(user: Pick<AppUser, "id" | "role">) {
  return new SignJWT({ role: user.role })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer("validasirekening")
    .setAudience("validasirekening-app")
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(secretKey());
}

function readCookie(request: Request, name: string) {
  const raw = request.headers.get("cookie") ?? "";
  const part = raw.split(";").map((item) => item.trim()).find((item) => item.startsWith(`${name}=`));
  return part ? decodeURIComponent(part.slice(name.length + 1)) : null;
}

export async function currentUser(request: Request): Promise<AppUser | null> {
  const token = readCookie(request, SESSION_COOKIE);
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey(), { issuer: "validasirekening", audience: "validasirekening-app" });
    if (!payload.sub) return null;
    await ensureSchema();
    const result = await getPool().query<AppUser>(
      `SELECT ${USER_COLUMNS} FROM users WHERE id = $1`,
      [payload.sub],
    );
    const user = result.rows[0];
    if (!user || user.status !== "active") return null;
    // Sesi yang diterbitkan sebelum password direset admin tidak berlaku lagi.
    if (user.pw_changed_at && typeof payload.iat === "number" && payload.iat < Math.floor(new Date(user.pw_changed_at).getTime() / 1000)) return null;
    return user;
  } catch {
    return null;
  }
}

export async function authenticateApiKey(request: Request): Promise<AppUser | null> {
  const authorization = request.headers.get("authorization");
  const supplied = authorization?.startsWith("Bearer ")
    ? authorization.slice(7).trim()
    : request.headers.get("x-api-key")?.trim();
  if (!supplied) return null;
  if (!/^cd_live_[A-Za-z0-9_-]{30,}$/.test(supplied)) return null;
  await ensureSchema();
  const apiKeyHash = createHash("sha256").update(supplied).digest("hex");
  const result = await getPool().query<AppUser>(
    `SELECT ${USER_COLUMNS} FROM users WHERE api_key_hash = $1`,
    [apiKeyHash],
  );
  const user = result.rows[0];
  return user?.status === "active" ? user : null;
}

export async function resolveUser(request: Request): Promise<{ user: AppUser | null; viaApiKey: boolean }> {
  const hasKey = Boolean(request.headers.get("authorization") || request.headers.get("x-api-key"));
  if (hasKey) return { user: await authenticateApiKey(request), viaApiKey: true };
  return { user: await currentUser(request), viaApiKey: false };
}

export function sessionCookie(token: string) {
  const attributes = [
    `${SESSION_COOKIE}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=604800",
  ];
  if (process.env.NODE_ENV === "production") attributes.push("Secure");
  return attributes.join("; ");
}

export function expiredSessionCookie() {
  const attributes = [`${SESSION_COOKIE}=`, "Path=/", "HttpOnly", "SameSite=Lax", "Max-Age=0"];
  if (process.env.NODE_ENV === "production") attributes.push("Secure");
  return attributes.join("; ");
}
