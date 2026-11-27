import { currentUser } from "@/lib/auth";
import { ensureSchema, inTransaction } from "@/lib/db";
import { fail, json } from "@/lib/http";
import { getSettings } from "@/lib/settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Tukar saldo/poin dengan paket unlimited. Pembelian saat masih aktif memperpanjang masa aktif. */
export async function POST(request: Request) {
  const user = await currentUser(request);
  if (!user) return fail("Silakan login terlebih dahulu.", 401);
  try {
    await ensureSchema();
    const settings = await getSettings();
    const outcome = await inTransaction(async (client) => {
      const locked = await client.query<{ balance: string }>(
        "SELECT balance FROM users WHERE id = $1 AND status = 'active' FOR UPDATE",
        [user.id],
      );
      if (!locked.rows[0]) return { ok: false as const, error: "Akun tidak aktif.", status: 403 };
      if (Number(locked.rows[0].balance) < settings.unlimitedPrice) {
        return { ok: false as const, error: "Saldo tidak mencukupi untuk membeli paket unlimited.", status: 402 };
      }
      const updated = await client.query<{ balance: string; unlimited_until: string }>(
        `UPDATE users
           SET balance = balance - $2,
               unlimited_until = GREATEST(COALESCE(unlimited_until, NOW()), NOW()) + make_interval(days => $3::int)
         WHERE id = $1
         RETURNING balance, unlimited_until`,
        [user.id, settings.unlimitedPrice, settings.unlimitedDays],
      );
      await client.query(
        `INSERT INTO balance_ledger (user_id, delta, balance_after, kind, note)
         VALUES ($1, $2, $3, 'unlimited', $4)`,
        [user.id, -settings.unlimitedPrice, updated.rows[0].balance, `Paket Unlimited ${settings.unlimitedDays} hari`],
      );
      return { ok: true as const, balance: Number(updated.rows[0].balance), until: new Date(updated.rows[0].unlimited_until).toISOString() };
    });
    if (!outcome.ok) return fail(outcome.error, outcome.status, outcome.status === 402 ? "INSUFFICIENT_BALANCE" : undefined);
    return json({ ok: true, balance: outcome.balance, unlimitedUntil: outcome.until, price: settings.unlimitedPrice, days: settings.unlimitedDays });
  } catch (error) {
    console.error("[unlimited] gagal", error);
    return fail("Pembelian paket unlimited tidak berhasil. Saldo tidak dipotong.", 500);
  }
}
