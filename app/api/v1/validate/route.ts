import { resolveUser } from "@/lib/auth";
import { fail, json, readJson } from "@/lib/http";
import { performValidation } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function handle(request: Request, input: Record<string, unknown>) {
  const { user } = await resolveUser(request);
  if (!user) return fail("API key tidak valid atau Anda belum login.", 401, "UNAUTHORIZED");
  if (user.status !== "active") return fail("Akun sedang ditangguhkan.", 403, "ACCOUNT_SUSPENDED");
  const result = await performValidation(user, input);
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
