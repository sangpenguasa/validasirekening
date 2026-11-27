import { compare, hash } from "bcryptjs";
import { currentUser } from "@/lib/auth";
import { ensureSchema, getPool } from "@/lib/db";
import { fail, json, readJson } from "@/lib/http";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const user = await currentUser(request);
  if (!user) return fail("Silakan login kembali.", 401);
  const body = await readJson(request);
  const current = body && typeof body.current === "string" ? body.current : "";
  const next = body && typeof body.next === "string" ? body.next : "";
  if (!current) return fail("Password saat ini wajib diisi.");
  if (next.length < 8 || next.length > 128) return fail("Password baru minimal 8 karakter.");
  if (next === current) return fail("Password baru harus berbeda dari password saat ini.");
  try {
    await ensureSchema();
    const row = await getPool().query<{ password_hash: string }>("SELECT password_hash FROM users WHERE id = $1", [user.id]);
    if (!row.rows[0] || !(await compare(current, row.rows[0].password_hash))) return fail("Password saat ini tidak cocok.", 403);
    await getPool().query("UPDATE users SET password_hash = $2 WHERE id = $1", [user.id, await hash(next, 12)]);
    return json({ ok: true });
  } catch { return fail("Password tidak berhasil diubah.", 500); }
}
