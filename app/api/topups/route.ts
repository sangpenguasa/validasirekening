import { currentUser } from "@/lib/auth";
import { ensureSchema, getPool } from "@/lib/db";
import { fail, json, readJson, toPositiveInt } from "@/lib/http";
import { getSettings } from "@/lib/settings";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const user = await currentUser(request);
  if (!user) return fail("Silakan login terlebih dahulu.", 401);
  try {
    await ensureSchema();
    const result = await getPool().query(
      "SELECT id, amount, note, status, created_at, reviewed_at FROM topup_requests WHERE user_id = $1 ORDER BY created_at DESC LIMIT 20",
      [user.id],
    );
    return json({ requests: result.rows, minimum: (await getSettings()).topupMinimum });
  } catch {
    return fail("Daftar pengajuan top-up belum dapat dimuat.", 500);
  }
}

export async function POST(request: Request) {
  const user = await currentUser(request);
  if (!user) return fail("Silakan login terlebih dahulu.", 401);
  const body = await readJson(request);
  if (!body) return fail("Data pengajuan tidak valid.");
  const amount = toPositiveInt(body.amount);
  await ensureSchema();
  const minimum = (await getSettings()).topupMinimum;
  if (!amount || amount < minimum) return fail(`Nominal top-up minimum Rp${minimum.toLocaleString("id-ID")}.`);
  const note = typeof body.note === "string" ? body.note.trim().slice(0, 200) : "";
  try {
    await ensureSchema();
    const result = await getPool().query(
      `INSERT INTO topup_requests (user_id, amount, note) VALUES ($1, $2, $3)
       RETURNING id, amount, note, status, created_at`,
      [user.id, amount, note || null],
    );
    return json({ request: result.rows[0] }, 201);
  } catch {
    return fail("Pengajuan top-up belum dapat dibuat.", 500);
  }
}
