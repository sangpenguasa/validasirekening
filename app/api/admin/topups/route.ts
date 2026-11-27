import { currentUser } from "@/lib/auth";
import { ensureSchema, getPool, inTransaction, type AppUser } from "@/lib/db";
import { fail, json, readJson } from "@/lib/http";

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
    const result = await getPool().query(
      `SELECT t.id, t.user_id, t.amount, t.note, t.status, t.created_at, t.reviewed_at,
        u.name AS user_name, u.email AS user_email
       FROM topup_requests t JOIN users u ON u.id = t.user_id
       ORDER BY CASE WHEN t.status = 'pending' THEN 0 ELSE 1 END, t.created_at DESC LIMIT 300`,
    );
    return json({ requests: result.rows });
  } catch {
    return fail("Daftar top-up belum dapat dimuat.", 500);
  }
}

export async function POST(request: Request) {
  const admin = await adminFor(request);
  if (admin instanceof Response) return admin;
  const body = await readJson(request);
  if (!body) return fail("Data aksi tidak valid.");
  const requestId = typeof body.requestId === "string" ? body.requestId : "";
  const action = body.action === "approve" || body.action === "reject" ? body.action : null;
  if (!/^[0-9a-f-]{36}$/i.test(requestId) || !action) return fail("ID pengajuan atau aksi tidak valid.");
  try {
    await ensureSchema();
    const result = await inTransaction(async (client) => {
      const requestRow = await client.query<{ id: string; user_id: string; amount: string; status: string }>(
        "SELECT id, user_id, amount, status FROM topup_requests WHERE id = $1 FOR UPDATE",
        [requestId],
      );
      const topup = requestRow.rows[0];
      if (!topup) return { kind: "error" as const, error: "Pengajuan tidak ditemukan.", status: 404 };
      if (topup.status !== "pending") return { kind: "error" as const, error: "Pengajuan ini sudah diproses.", status: 409 };
      const nextStatus = action === "approve" ? "approved" : "rejected";
      await client.query(
        "UPDATE topup_requests SET status = $2, reviewed_by = $3, reviewed_at = NOW() WHERE id = $1",
        [requestId, nextStatus, admin.id],
      );
      if (action === "approve") {
        const credit = await client.query<{ balance: string }>(
          "UPDATE users SET balance = balance + $2 WHERE id = $1 RETURNING balance",
          [topup.user_id, topup.amount],
        );
        if (!credit.rows[0]) throw new Error("Akun pengguna tidak ditemukan.");
        await client.query(
          `INSERT INTO balance_ledger (user_id, delta, balance_after, kind, note, actor_id, reference_id)
           VALUES ($1, $2, $3, 'topup', 'Top-up disetujui admin', $4, $5)`,
          [topup.user_id, topup.amount, credit.rows[0].balance, admin.id, requestId],
        );
      }
      return { kind: "success" as const, status: nextStatus };
    });
    if (result.kind === "error") return fail(result.error, result.status);
    return json({ status: result.status });
  } catch {
    return fail("Pengajuan top-up tidak berhasil diproses.", 500);
  }
}
