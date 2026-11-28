import { currentUser } from "@/lib/auth";
import { ensureSchema, getPool } from "@/lib/db";
import { isUnlimitedActive } from "@/lib/provider";
import { fail, json } from "@/lib/http";
import { getSettings } from "@/lib/settings";
import { getMaintenance, publicMaintenance } from "@/lib/maintenance";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const user = await currentUser(request);
  if (!user) return fail("Silakan login untuk melihat dashboard.", 401);
  try {
    await ensureSchema();
    const pool = getPool();
    const [checks, ledger, topups, month, settings, maintenance] = await Promise.all([
      pool.query("SELECT id, check_type, code, provider_name, account_number_masked, charged_amount, result_status, created_at FROM check_logs WHERE user_id = $1 ORDER BY created_at DESC LIMIT 20", [user.id]),
      pool.query("SELECT id, delta, balance_after, kind, note, created_at FROM balance_ledger WHERE user_id = $1 ORDER BY created_at DESC LIMIT 6", [user.id]),
      pool.query("SELECT id, amount, note, status, created_at FROM topup_requests WHERE user_id = $1 ORDER BY created_at DESC LIMIT 6", [user.id]),
      pool.query("SELECT COUNT(*)::int AS count FROM check_logs WHERE user_id = $1 AND created_at >= date_trunc('month', NOW())", [user.id]),
      getSettings(),
      getMaintenance(),
    ]);
    return json({
      user: { id: user.id, name: user.name, email: user.email, role: user.role, balance: Number(user.balance), apiKeyPrefix: user.api_key_prefix, status: user.status, createdAt: user.created_at, unlimitedActive: isUnlimitedActive(user.unlimited_until), unlimitedUntil: isUnlimitedActive(user.unlimited_until) ? new Date(user.unlimited_until!).toISOString() : null },
      unlimited: { price: settings.unlimitedPrice, days: settings.unlimitedDays },
      pricePerCheck: settings.priceEwallet,
      prices: { ewallet: settings.priceEwallet, bank: settings.priceBank },
      minimumTopup: settings.topupMinimum,
      checks: checks.rows,
      ledger: ledger.rows,
      topups: topups.rows,
      checksThisMonth: month.rows[0]?.count ?? 0,
      maintenance: publicMaintenance(maintenance),
    });
  } catch {
    return fail("Data dashboard belum dapat dimuat.", 500);
  }
}
