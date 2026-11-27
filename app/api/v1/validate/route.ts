import { resolveUser } from "@/lib/auth";
import { fail, json, readJson } from "@/lib/http";
import { logFailedHit, performValidation } from "@/lib/validation";
import { getMaintenance, isBlockedByMaintenance } from "@/lib/maintenance";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function handle(request: Request, input: Record<string, unknown>) {
  const startedAt = Date.now();
  const { user, viaApiKey } = await resolveUser(request);
  if (!user) return fail("API key tidak valid atau Anda belum login.", 401, "UNAUTHORIZED");
  if (user.status !== "active") return fail("Akun sedang ditangguhkan.", 403, "ACCOUNT_SUSPENDED");
  // Mode maintenance: diblokir SEBELUM provider dipanggil & saldo disentuh (tidak ada biaya). Admin dikecualikan.
  const maintenance = await getMaintenance();
  if (isBlockedByMaintenance(maintenance, { viaApiKey, role: user.role })) {
    const retry = maintenance.until ? Math.max(1, Math.ceil((new Date(maintenance.until).getTime() - Date.now()) / 1000)) : 300;
    return json(
      { error: maintenance.message, code: "API_MAINTENANCE", maintenance: true, until: maintenance.until },
      503,
      { "Retry-After": String(retry) },
    );
  }
  const meta = { via: viaApiKey ? "api" as const : "web" as const, startedAt };
  const result = await performValidation(user, input, meta);
  if (!result.ok && [402, 500, 502].includes(result.status)) await logFailedHit(user, input, result.status, meta);
  if (!result.ok) return json({ error: result.error, code: result.code, ...("detail" in result && result.detail ? { detail: result.detail } : {}) }, result.status);
  return json({
    success: true,
    valid: result.verdict === "valid",
    status: result.verdict,
    name: result.name,
    message: result.message,
    account_type: result.accountType,
    initial_match: result.initialMatch,
    data: result.data,
    billed: result.billed,
    balance: result.balance,
    unlimited: result.unlimited,
    unlimited_until: result.unlimitedUntil,
    type: result.type,
    code: result.code,
    provider: result.providerName,
    initial: result.initial,
  });
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  return handle(request, {
    type: params.get("type"),
    code: params.get("code"),
    account_number: params.get("account_number"),
    initial: params.get("initial"),
  });
}

export async function POST(request: Request) {
  const body = await readJson(request);
  if (!body) return fail("Body JSON tidak valid.");
  return handle(request, body);
}
