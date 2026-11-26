import { currentUser } from "@/lib/auth";
import { ensureSchema } from "@/lib/db";
import { fail, json, readJson, toPositiveInt } from "@/lib/http";
import { getSettings, saveSettings } from "@/lib/settings";

export const runtime = "nodejs";

async function adminOnly(request: Request) {
  const user = await currentUser(request);
  if (!user) return fail("Admin harus login terlebih dahulu.", 401);
  if (user.role !== "admin") return fail("Akses khusus admin.", 403);
  return null;
}

export async function GET(request: Request) {
  const denied = await adminOnly(request);
  if (denied) return denied;
  try { await ensureSchema(); return json({ settings: await getSettings() }); }
  catch { return fail("Pengaturan belum dapat dimuat.", 500); }
}

export async function POST(request: Request) {
  const denied = await adminOnly(request);
  if (denied) return denied;
  const body = await readJson(request);
  if (!body) return fail("Data pengaturan tidak valid.");
  const priceEwallet = toPositiveInt(body.priceEwallet, 10_000_000);
  const priceBank = toPositiveInt(body.priceBank, 10_000_000);
  const topupMinimum = toPositiveInt(body.topupMinimum, 100_000_000);
  if (!priceEwallet || !priceBank || !topupMinimum) return fail("Semua nominal harus berupa angka bulat lebih dari 0.");
  try {
    await ensureSchema();
    await saveSettings({ priceEwallet, priceBank, topupMinimum });
    return json({ settings: { priceEwallet, priceBank, topupMinimum } });
  } catch { return fail("Pengaturan tidak berhasil disimpan.", 500); }
}
