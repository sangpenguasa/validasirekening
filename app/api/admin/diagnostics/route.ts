import { currentUser } from "@/lib/auth";
import { fail, json } from "@/lib/http";
import { callProvider, normalizeProviderResponse, providerBases, providerApiKey, redactSecret, type ValidationType } from "@/lib/provider";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Tes koneksi ke provider (khusus admin). Tidak memotong saldo siapa pun dan tidak menulis ke database. */
export async function GET(request: Request) {
  const user = await currentUser(request);
  if (!user) return fail("Admin harus login terlebih dahulu.", 401);
  if (user.role !== "admin") return fail("Akses khusus admin.", 403);
  const probes: { type: ValidationType; code: string; account: string }[] = [
    { type: "ewallet", code: "DANA", account: "081234567890" },
    { type: "bank", code: "002", account: "123456789012" },
  ];
  const results = [];
  for (const probe of probes) {
    const env = probe.type === "ewallet" ? process.env.EWALLET_API_BASE : process.env.BANK_API_BASE;
    const apiKey = providerApiKey(probe.type, probe.type === "ewallet" ? process.env.EWALLET_API_KEY : process.env.BANK_API_KEY);
    for (const base of providerBases(probe.type, env)) {
      const started = Date.now();
      const call = await callProvider([base], { code: probe.code, account_number: probe.account, apiKey }, { timeoutMs: 8000 });
      const ms = Date.now() - started;
      if (call.kind === "network") {
        results.push({ type: probe.type, base, reachable: false, error: call.detail, ms });
      } else {
        const n = normalizeProviderResponse(call.payload, call.status, call.jsonBody, { type: probe.type });
        results.push({
          type: probe.type, base, reachable: true, httpStatus: call.status, jsonBody: call.jsonBody,
          verdict: n.verdict, ms, sample: redactSecret(JSON.stringify(call.payload), apiKey).slice(0, 300),
        });
      }
    }
  }
  return json({ results });
}
