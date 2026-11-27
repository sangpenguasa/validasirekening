import { currentUser } from "@/lib/auth";
import { ensureSchema, getPool } from "@/lib/db";
import { fail, json, readJson } from "@/lib/http";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const user = await currentUser(request);
  if (!user) return fail("Silakan login kembali.", 401);
  const body = await readJson(request);
  const name = body && typeof body.name === "string" ? body.name.trim() : "";
  if (name.length < 2 || name.length > 80) return fail("Nama harus berisi 2–80 karakter.");
  try {
    await ensureSchema();
    await getPool().query("UPDATE users SET name = $2 WHERE id = $1", [user.id, name]);
    return json({ name });
  } catch { return fail("Nama tidak berhasil disimpan.", 500); }
}
