import { getPool } from "@/lib/db";

export type AppSettings = {
  priceEwallet: number;
  priceBank: number;
  topupMinimum: number;
  /** Harga paket unlimited (dipotong dari saldo/poin). */
  unlimitedPrice: number;
  /** Masa aktif paket unlimited (hari) setiap pembelian. */
  unlimitedDays: number;
};

function envInt(name: string, fallback: number) {
  const value = Number(process.env[name]);
  return Number.isSafeInteger(value) && value > 0 ? value : fallback;
}

/** Pengaturan yang dapat diubah admin (tabel app_settings). Default dari env / nilai bawaan. */
export async function getSettings(): Promise<AppSettings> {
  const base = envInt("CHECK_PRICE_IDR", 100);
  const settings: AppSettings = {
    priceEwallet: base,
    priceBank: base,
    topupMinimum: envInt("TOPUP_MINIMUM_IDR", 10000),
    unlimitedPrice: envInt("UNLIMITED_PRICE_IDR", 150000),
    unlimitedDays: envInt("UNLIMITED_DAYS", 30),
  };
  try {
    const rows = await getPool().query<{ key: string; value: string }>("SELECT key, value FROM app_settings");
    for (const { key, value } of rows.rows) {
      const n = Number(value);
      if (!Number.isSafeInteger(n) || n <= 0) continue;
      if (key === "price_ewallet") settings.priceEwallet = n;
      if (key === "price_bank") settings.priceBank = n;
      if (key === "topup_minimum") settings.topupMinimum = n;
      if (key === "unlimited_price") settings.unlimitedPrice = n;
      if (key === "unlimited_days") settings.unlimitedDays = n;
    }
  } catch { /* tabel belum ada / DB error: pakai default */ }
  return settings;
}

export async function saveSettings(next: AppSettings) {
  const entries: [string, number][] = [
    ["price_ewallet", next.priceEwallet],
    ["price_bank", next.priceBank],
    ["topup_minimum", next.topupMinimum],
    ["unlimited_price", next.unlimitedPrice],
    ["unlimited_days", next.unlimitedDays],
  ];
  for (const [key, value] of entries) {
    await getPool().query(
      "INSERT INTO app_settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value",
      [key, String(value)],
    );
  }
}
