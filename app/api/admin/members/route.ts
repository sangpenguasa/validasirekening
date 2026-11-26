import { currentUser } from "@/lib/auth";
import { ensureSchema, getPool, inTransaction, type AppUser } from "@/lib/db";
import { fail, json, readJson, toPositiveInt } from "@/lib/http";

export const runtime = "nodejs";

async function adminFor(request: Request): Promise<AppUser | Response> {
  const user = await currentUser(request);
  if (!user) return fail("Admin harus login terlebih dahulu.", 401);
  if (user.role !== "admin") return fail("Akses khusus admin.", 403);
  return user;
}

export async function GET(request: Request) {
  const admin = await adminFor(request);
  if (admin instanceof Response) return admin;
  try {
    await ensureSchema();
    const [members, stats] = await Promise.all([
      getPool().query(
        `SELECT u.id, u.name, u.email, u.role, u.status, u.balance, u.api_key_prefix, u.created_at,
          (SELECT COUNT(*)::int FROM check_logs c WHERE c.user_id = u.id) AS check_count
         FROM users u ORDER BY u.created_at DESC LIMIT 500`,
      ),
      getPool().query(`SELECT COUNT(*)::int AS members,
        COUNT(*) FILTER (WHERE status = 'active')::int AS active,
        COUNT(*) FILTER (WHERE status = 'suspended')::int AS suspended,
        COUNT(*) FILTER (WHERE role = 'admin')::int AS admins FROM users`),
    ]);
    return json({ members: members.rows, stats: stats.rows[0] });
  } catch {
    return fail("Data anggota belum dapat dimuat.", 500);
  }
}

export async function POST(request: Request) {
  const admin = await adminFor(request);
  if (admin instanceof Response) return admin;
  const body = await readJson(request);
  if (!body) return fail("Data aksi tidak valid.");
  const action = body.action;
  const userId = typeof body.userId === "string" ? body.userId : "";
  if (!/^[0-9a-f-]{36}$/i.test(userId)) return fail("ID anggota tidak valid.");
  try {
    await ensureSchema();
    if (action === "suspend" || action === "activate") {
      if (userId === admin.id && action === "suspend") return fail("Admin tidak dapat menangguhkan akun yang sedang digunakan.");
      const result = await getPool().query(
        "UPDATE users SET status = $2 WHERE id = $1 RETURNING id, name, email, role, status, balance",
        [userId, action === "suspend" ? "suspended" : "active"],
      );
      if (!result.rows[0]) return fail("Anggota tidak ditemukan.", 404);
      return json({ member: result.rows[0] });
    }
    if (action === "adjust_balance") {
      const amount = toPositiveInt(body.amount);
      const direction = body.direction === "debit" ? "debit" : body.direction === "credit" ? "credit" : null;
      if (!amount || !direction) return fail("Nominal dan jenis perubahan saldo tidak valid.");
      const delta = direction === "credit" ? amount : -amount;
      const note = typeof body.note === "string" ? body.note.trim().slice(0, 160) : "Penyesuaian manual admin";
      const updated = await inTransaction(async (client) => {
        const result = await client.query<{ balance: string }>(
          "UPDATE users SET balance = balance + $2 WHERE id = $1 AND balance + $2 >= 0 RETURNING balance",
          [userId, delta],
        );
        if (!result.rows[0]) return null;
        await client.query(
          `INSERT INTO balance_ledger (user_id, delta, balance_after, kind, note, actor_id)
           VALUES ($1, $2, $3, 'admin_adjustment', $4, $5)`,
          [userId, delta, result.rows[0].balance, note || "Penyesuaian manual admin", admin.id],
        );
        return result.rows[0].balance;
      });
      if (updated === null) return fail("Anggota tidak ditemukan atau saldo tidak cukup untuk debit.", 409);
      return json({ balance: Number(updated) });
    }
    return fail("Aksi admin tidak dikenal.");
  } catch {
    return fail("Perubahan anggota tidak berhasil disimpan.", 500);
  }
}
