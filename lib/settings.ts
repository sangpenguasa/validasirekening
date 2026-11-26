import { getPool } from "@/lib/db";

export type AppSettings = { priceEwallet: number; priceBank: number; topupMinimum: number };

function envInt(name: string, fallback: number) {
  const value = Number(process.env[name]);
  return Number.isSafeInteger(value) && value > 0 ? value : fallback;
}

/** Pengaturan yang dapat diubah admin (tabel app_settings). Default dari env / nilai bawaan. */
export async function getSettings(): Promise<AppSettings> {
  const base = envInt("CHECK_PRICE_IDR", 100);
  const settings: AppSettings = { priceEwallet: base, priceBank: base, topupMinimum: envInt("TOPUP_MINIMUM_IDR", 10000) };
  try {
    const rows = await getPool().query<{ key: string; value: string }>("SELECT key, value FROM app_settings");
    for (const { key, value } of rows.rows) {
      const n = Number(value);
      if (!Number.isSafeInteger(n) || n <= 0) continue;
      if (key === "price_ewallet") settings.priceEwallet = n;
      if (key === "price_bank") settings.priceBank = n;
      if (key === "topup_minimum") settings.topupMinimum = n;
    }
  } catch { /* tabel belum ada / DB error: pakai default */ }
  return settings;
}

export async function saveSettings(next: AppSettings) {
  const entries: [string, number][] = [["price_ewallet", next.priceEwallet], ["price_bank", next.priceBank], ["topup_minimum", next.topupMinimum]];
  for (const [key, value] of entries) {
    await getPool().query(
      "INSERT INTO app_settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value",
      [key, String(value)],
    );
  }
}
