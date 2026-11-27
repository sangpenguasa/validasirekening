import { currentUser } from "@/lib/auth";
import { ensureSchema } from "@/lib/db";
import { fail, json } from "@/lib/http";
import { listHits, parsePage } from "@/lib/hits";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Hit log milik user yang sedang login (10 per halaman). */
export async function GET(request: Request) {
  const user = await currentUser(request);
  if (!user) return fail("Silakan login untuk melihat hit log.", 401);
  try {
    await ensureSchema();
    const page = parsePage(new URL(request.url).searchParams.get("page"));
    return json(await listHits(user.id, page));
  } catch (error) {
    console.error("[hits] gagal memuat", error);
    return fail("Hit log belum dapat dimuat.", 500);
  }
}
