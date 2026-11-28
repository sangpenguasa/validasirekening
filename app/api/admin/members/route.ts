import { hash } from "bcryptjs";
import { randomBytes } from "node:crypto";
import { currentUser } from "@/lib/auth";
import { ensureSchema, getPool, inTransaction, type AppUser } from "@/lib/db";
import { fail, json, readJson, toPositiveInt } from "@/lib/http";

export const runtime = "nodejs";

/** Batas 1 kuadriliun per operasi: praktis tanpa batas, tetap aman untuk bilangan bulat JS & BIGINT. */
const MAX_ADMIN_AMOUNT = 1_000_000_000_000_000;
const MAX_BALANCE = 9_000_000_000_000_000;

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
        `SELECT u.id, u.name, u.email, u.role, u.status, u.balance, u.api_key_prefix, u.created_at, u.unlimited_until,
          (u.unlimited_until IS NOT NULL AND u.unlimited_until > NOW()) AS unlimited_active,
          (SELECT COUNT(*)::int FROM check_logs c WHERE c.user_id = u.id) AS check_count
         FROM users u ORDER BY u.created_at DESC LIMIT 500`,
      ),
      getPool().query(`SELECT COUNT(*)::int AS members,
        COUNT(*) FILTER (WHERE status = 'active')::int AS active,
        COUNT(*) FILTER (WHERE status = 'suspended')::int AS suspended,
        COUNT(*) FILTER (WHERE role = 'admin')::int AS admins,
        COUNT(*) FILTER (WHERE unlimited_until > NOW())::int AS unlimited
        FROM users`),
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
      const amount = toPositiveInt(body.amount, MAX_ADMIN_AMOUNT);
      const direction = body.direction === "debit" ? "debit" : body.direction === "credit" ? "credit" : null;
      if (!amount || !direction) return fail("Nominal dan jenis perubahan saldo tidak valid.");
      const delta = direction === "credit" ? amount : -amount;
      const note = typeof body.note === "string" ? body.note.trim().slice(0, 160) : "Penyesuaian manual admin";
      const updated = await inTransaction(async (client) => {
        const result = await client.query<{ balance: string }>(
          "UPDATE users SET balance = balance + $2 WHERE id = $1 AND balance + $2 >= 0 AND balance + $2 <= $3 RETURNING balance",
          [userId, delta, MAX_BALANCE],
        );
        if (!result.rows[0]) return null;
        await client.query(
          `INSERT INTO balance_ledger (user_id, delta, balance_after, kind, note, actor_id)
           VALUES ($1, $2, $3, 'admin_adjustment', $4, $5)`,
          [userId, delta, result.rows[0].balance, note || "Penyesuaian manual admin", admin.id],
        );
        return result.rows[0].balance;
      });
      if (updated === null) return fail("Anggota tidak ditemukan, saldo tidak cukup untuk debit, atau melebihi batas saldo maksimum.", 409);
      return json({ balance: Number(updated) });
    }

    if (action === "grant_unlimited") {
      const days = toPositiveInt(body.days, 3650);
      if (!days) return fail("Jumlah hari harus 1–3650.");
      const result = await getPool().query<{ unlimited_until: string }>(
        `UPDATE users SET unlimited_until = GREATEST(COALESCE(unlimited_until, NOW()), NOW()) + make_interval(days => $2::int)
         WHERE id = $1 RETURNING unlimited_until`,
        [userId, days],
      );
      if (!result.rows[0]) return fail("Anggota tidak ditemukan.", 404);
      return json({ unlimitedUntil: new Date(result.rows[0].unlimited_until).toISOString() });
    }

    if (action === "revoke_unlimited") {
      const result = await getPool().query("UPDATE users SET unlimited_until = NULL WHERE id = $1 RETURNING id", [userId]);
      if (!result.rows[0]) return fail("Anggota tidak ditemukan.", 404);
      return json({ ok: true });
    }

    if (action === "reset_password") {
      const target = await getPool().query<{ role: string }>("SELECT role FROM users WHERE id = $1", [userId]);
      if (!target.rows[0]) return fail("Anggota tidak ditemukan.", 404);
      if (target.rows[0].role === "admin") return fail("Password admin diganti lewat menu Profil & keamanan.", 403);
      const supplied = typeof body.newPassword === "string" ? body.newPassword : "";
      if (supplied && (supplied.length < 8 || supplied.length > 128)) return fail("Password baru minimal 8 karakter.");
      const generated = !supplied;
      const password = supplied || randomBytes(9).toString("base64url");
      await getPool().query(
        "UPDATE users SET password_hash = $2, pw_changed_at = NOW() WHERE id = $1",
        [userId, await hash(password, 12)],
      );
      // Password hanya dikembalikan bila dibuat otomatis; sesi lama member otomatis tidak berlaku.
      return json({ ok: true, ...(generated ? { password } : {}) });
    }

    if (action === "delete_member") {
      if (userId === admin.id) return fail("Akun yang sedang digunakan tidak dapat dihapus.");
      if (body.confirm !== true) return fail("Penghapusan harus dikonfirmasi.");
      const target = await getPool().query<{ role: string }>("SELECT role FROM users WHERE id = $1", [userId]);
      if (!target.rows[0]) return fail("Anggota tidak ditemukan.", 404);
      if (target.rows[0].role === "admin") return fail("Akun admin tidak dapat dihapus lewat panel.", 403);
      await inTransaction(async (client) => {
        await client.query("UPDATE balance_ledger SET actor_id = NULL WHERE actor_id = $1", [userId]);
        await client.query("UPDATE topup_requests SET reviewed_by = NULL WHERE reviewed_by = $1", [userId]);
        await client.query("DELETE FROM balance_ledger WHERE user_id = $1", [userId]);
        await client.query("DELETE FROM topup_requests WHERE user_id = $1", [userId]);
        await client.query("DELETE FROM check_logs WHERE user_id = $1", [userId]);
        await client.query("DELETE FROM users WHERE id = $1", [userId]);
      });
      return json({ ok: true });
    }

    return fail("Aksi admin tidak dikenal.");
  } catch (error) {
    console.error("[admin/members] gagal", error);
    return fail("Perubahan anggota tidak berhasil disimpan.", 500);
  }
}
