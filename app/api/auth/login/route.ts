import { compare } from "bcryptjs";
import { ensureSchema, getPool, safeUser, type AppUser } from "@/lib/db";
import { makeSession, sessionCookie } from "@/lib/auth";
import { fail, json, readJson } from "@/lib/http";

export const runtime = "nodejs";

type LoginRow = AppUser & { password_hash: string };

export async function POST(request: Request) {
  const body = await readJson(request);
  if (!body) return fail("Data login tidak valid.");
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!email || !password) return fail("Email/username dan password wajib diisi.");
  try {
    await ensureSchema();
    const result = await getPool().query<LoginRow>(
      `SELECT id, name, email, role, status, balance, api_key_prefix, created_at, password_hash
       FROM users WHERE email = $1`,
      [email],
    );
    const user = result.rows[0];
    if (!user || !(await compare(password, user.password_hash))) return fail("Email/username atau password tidak cocok.", 401);
    if (user.status !== "active") return fail("Akun sedang ditangguhkan. Hubungi admin.", 403, "ACCOUNT_SUSPENDED");
    const token = await makeSession(user);
    return json({ user: safeUser(user) }, 200, { "set-cookie": sessionCookie(token) });
  } catch {
    return fail("Login belum dapat diproses. Periksa konfigurasi server.", 500);
  }
}
