import { hash } from "bcryptjs";
import { createHash, randomBytes } from "node:crypto";
import { ensureSchema, getPool, safeUser, type AppUser } from "@/lib/db";
import { makeSession, sessionCookie } from "@/lib/auth";
import { fail, isEmail, json, readJson } from "@/lib/http";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const body = await readJson(request);
  if (!body) return fail("Data pendaftaran tidak valid.");
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (name.length < 2 || name.length > 80) return fail("Nama harus berisi 2–80 karakter.");
  if (!isEmail(email)) return fail("Format email tidak valid.");
  if (password.length < 10 || password.length > 128) return fail("Password minimal 10 karakter.");
  try {
    await ensureSchema();
    const apiKey = `cd_live_${randomBytes(32).toString("base64url")}`;
    const apiKeyHash = createHash("sha256").update(apiKey).digest("hex");
    const passwordHash = await hash(password, 12);
    const result = await getPool().query<AppUser>(
      `INSERT INTO users (name, email, password_hash, api_key_hash, api_key_prefix)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, name, email, role, status, balance, api_key_prefix, created_at`,
      [name, email, passwordHash, apiKeyHash, apiKey.slice(0, 16)],
    );
    const user = result.rows[0];
    const token = await makeSession(user);
    return json({ user: safeUser(user), apiKey }, 201, { "set-cookie": sessionCookie(token) });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "23505") {
      return fail("Email sudah terdaftar.", 409, "EMAIL_EXISTS");
    }
    return fail("Pendaftaran belum berhasil. Periksa konfigurasi server dan coba lagi.", 500);
  }
}
