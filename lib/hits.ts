import { getPool } from "@/lib/db";

export const HITS_PAGE_SIZE = 10;

export type HitRow = {
  id: string;
  created_at: string;
  check_type: "bank" | "ewallet";
  code: string;
  provider_name: string;
  account_number_masked: string;
  charged_amount: string;
  result_status: string | null;
  result_name: string | null;
  latency_ms: number | null;
  http_status: number | null;
  via: "api" | "web" | null;
};

/** Hit log satu user, terbaru dulu, per halaman. */
export async function listHits(userId: string, page: number, pageSize = HITS_PAGE_SIZE) {
  const pool = getPool();
  const total = (await pool.query<{ count: number }>("SELECT COUNT(*)::int AS count FROM check_logs WHERE user_id = $1", [userId])).rows[0]?.count ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const rows = await pool.query<HitRow>(
    `SELECT id, created_at, check_type, code, provider_name, account_number_masked, charged_amount,
            result_status, result_name, latency_ms, http_status, via
       FROM check_logs WHERE user_id = $1
      ORDER BY created_at DESC, id DESC LIMIT $2 OFFSET $3`,
    [userId, pageSize, (safePage - 1) * pageSize],
  );
  return { hits: rows.rows, page: safePage, pageSize, total, totalPages };
}

export function parsePage(value: string | null) {
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0 && n < 1_000_000 ? n : 1;
}
