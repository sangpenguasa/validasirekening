import { currentUser } from "@/lib/auth";
import { ensureSchema } from "@/lib/db";
import { fail, json, readJson } from "@/lib/http";
import { getMaintenance, saveMaintenance } from "@/lib/maintenance";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function adminOnly(request: Request) {
  const user = await currentUser(request);
  if (!user) return fail("Admin harus login terlebih dahulu.", 401);
  if (user.role !== "admin") return fail("Akses khusus admin.", 403);
  return null;
}

export async function GET(request: Request) {
  const denied = await adminOnly(request);
  if (denied) return denied;
  try { await ensureSchema(); return json({ maintenance: await getMaintenance() }); }
  catch { return fail("Status maintenance belum dapat dimuat.", 500); }
}

export async function POST(request: Request) {
  const denied = await adminOnly(request);
  if (denied) return denied;
  const body = await readJson(request);
  if (!body) return fail("Data maintenance tidak valid.");
  if (typeof body.enabled !== "boolean") return fail("Field enabled harus true/false.");
  const scope = body.scope === "all" ? "all" : "api";
  const message = typeof body.message === "string" ? body.message : "";

  // Perkiraan selesai (opsional): ISO string atau durasi menit dari sekarang.
  let until: string | null = null;
  if (typeof body.untilMinutes === "number" && Number.isFinite(body.untilMinutes) && body.untilMinutes > 0) {
    if (body.untilMinutes > 60 * 24 * 30) return fail("Durasi maksimal 30 hari.");
    until = new Date(Date.now() + Math.floor(body.untilMinutes) * 60_000).toISOString();
  } else if (typeof body.until === "string" && body.until.trim()) {
    const ms = new Date(body.until).getTime();
    if (!Number.isFinite(ms)) return fail("Format waktu selesai tidak valid.");
    if (body.enabled && ms <= Date.now()) return fail("Waktu selesai harus di masa depan.");
    until = new Date(ms).toISOString();
  }
  try {
    await ensureSchema();
    return json({ maintenance: await saveMaintenance({ enabled: body.enabled, scope, message, until }) });
  } catch (error) {
    console.error("[admin/maintenance] gagal menyimpan", error);
    return fail("Status maintenance tidak berhasil disimpan.", 500);
  }
}
