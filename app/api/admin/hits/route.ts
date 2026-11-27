import { currentUser } from "@/lib/auth";
import { ensureSchema, getPool } from "@/lib/db";
import { fail, json } from "@/lib/http";
import { listHits, parsePage } from "@/lib/hits";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Batas hari/bulan memakai zona waktu WIB (Asia/Jakarta).
const DAY_START = "(date_trunc('day', NOW() AT TIME ZONE 'Asia/Jakarta') AT TIME ZONE 'Asia/Jakarta')";
const MONTH_START = "(date_trunc('month', NOW() AT TIME ZONE 'Asia/Jakarta') AT TIME ZONE 'Asia/Jakarta')";

/**
 * Admin:
 *  - GET /api/admin/hits            -> ringkasan hit semua user + grafik 14 hari
 *  - GET /api/admin/hits?userId=..  -> hit log satu user (10 per halaman)
 */
export async function GET(request: Request) {
  const admin = await currentUser(request);
  if (!admin) return fail("Admin harus login terlebih dahulu.", 401);
  if (admin.role !== "admin") return fail("Akses khusus admin.", 403);
  const params = new URL(request.url).searchParams;
  try {
    await ensureSchema();
    const userId = params.get("userId");
    if (userId) {
      if (!/^[0-9a-f-]{36}$/i.test(userId)) return fail("ID anggota tidak valid.");
      return json(await listHits(userId, parsePage(params.get("page"))));
    }
    const pool = getPool();
    const [totals, daily, users] = await Promise.all([
      pool.query(`SELECT
          COUNT(*) FILTER (WHERE created_at >= ${DAY_START})::int AS today,
          COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '7 days')::int AS week,
          COUNT(*) FILTER (WHERE created_at >= ${MONTH_START})::int AS month,
          COUNT(*)::int AS total,
          COUNT(DISTINCT user_id) FILTER (WHERE created_at >= ${DAY_START})::int AS active_today,
          COUNT(*) FILTER (WHERE created_at >= ${DAY_START} AND result_status = 'error')::int AS errors_today
        FROM check_logs`),
      pool.query(`SELECT to_char(d.day, 'YYYY-MM-DD') AS day, COALESCE(c.hits, 0)::int AS hits
        FROM generate_series(((NOW() AT TIME ZONE 'Asia/Jakarta')::date - 13)::timestamp, (NOW() AT TIME ZONE 'Asia/Jakarta')::date::timestamp, INTERVAL '1 day') AS d(day)
        LEFT JOIN (
          SELECT (created_at AT TIME ZONE 'Asia/Jakarta')::date AS day, COUNT(*) AS hits
          FROM check_logs WHERE created_at >= NOW() - INTERVAL '15 days' GROUP BY 1
        ) c ON c.day = d.day::date
        ORDER BY d.day`),
      pool.query(`SELECT u.id, u.name, u.email, u.role, u.status,
          COALESCE(h.today, 0)::int AS today, COALESCE(h.week, 0)::int AS week, COALESCE(h.month, 0)::int AS month,
          COALESCE(h.total, 0)::int AS total, COALESCE(h.valid, 0)::int AS valid, COALESCE(h.invalid, 0)::int AS invalid,
          COALESCE(h.errors, 0)::int AS errors, COALESCE(h.via_api, 0)::int AS via_api, COALESCE(h.via_web, 0)::int AS via_web,
          COALESCE(h.charged, 0)::bigint AS charged, h.last_hit
        FROM users u
        LEFT JOIN (
          SELECT user_id,
            COUNT(*) FILTER (WHERE created_at >= ${DAY_START}) AS today,
            COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '7 days') AS week,
            COUNT(*) FILTER (WHERE created_at >= ${MONTH_START}) AS month,
            COUNT(*) AS total,
            COUNT(*) FILTER (WHERE result_status = 'valid') AS valid,
            COUNT(*) FILTER (WHERE result_status = 'invalid') AS invalid,
            COUNT(*) FILTER (WHERE result_status = 'error') AS errors,
            COUNT(*) FILTER (WHERE via = 'api') AS via_api,
            COUNT(*) FILTER (WHERE via = 'web') AS via_web,
            SUM(charged_amount) AS charged, MAX(created_at) AS last_hit
          FROM check_logs GROUP BY user_id
        ) h ON h.user_id = u.id
        ORDER BY COALESCE(h.today, 0) DESC, COALESCE(h.month, 0) DESC, COALESCE(h.total, 0) DESC, u.created_at DESC
        LIMIT 500`),
    ]);
    return json({ totals: totals.rows[0], daily: daily.rows, users: users.rows });
  } catch (error) {
    console.error("[admin/hits] gagal memuat", error);
    return fail("Dashboard hit belum dapat dimuat.", 500);
  }
}
