import { currentUser } from "@/lib/auth";
import { ensureSchema } from "@/lib/db";
import { fail, json, readJson, toPositiveInt } from "@/lib/http";
import { getSettings, saveSettings } from "@/lib/settings";

export const runtime = "nodejs";

const MAX_AMOUNT = 1_000_000_000_000_000;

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
  // Harga paket unlimited bebas ditentukan admin (batas hanya agar tetap bilangan bulat aman).
  const unlimitedPrice = toPositiveInt(body.unlimitedPrice, MAX_AMOUNT);
  const unlimitedDays = toPositiveInt(body.unlimitedDays, 3650);
  if (!priceEwallet || !priceBank || !topupMinimum || !unlimitedPrice || !unlimitedDays) {
    return fail("Semua nominal harus berupa angka bulat lebih dari 0 (masa aktif unlimited 1–3650 hari).");
  }
  try {
    await ensureSchema();
    const next = { priceEwallet, priceBank, topupMinimum, unlimitedPrice, unlimitedDays };
    await saveSettings(next);
    return json({ settings: next });
  } catch { return fail("Pengaturan tidak berhasil disimpan.", 500); }
}
