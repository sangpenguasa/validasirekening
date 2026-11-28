import { getPool, inTransaction, maskAccountNumber, type AppUser } from "@/lib/db";
import { EWALLETS, getBankName } from "@/lib/banks";
import { getSettings } from "@/lib/settings";
import {
  callProvider, decideBilling, isUnlimitedActive, normalizeProviderResponse, providerBases, providerApiKey, redactSecret,
  type ValidationType, type Verdict,
} from "@/lib/provider";

export type { ValidationType } from "@/lib/provider";

function validationError(error: string, status: number, code: string, detail?: string) {
  return { ok: false as const, error, status, code, ...(detail ? { detail } : {}) };
}

export type HitMeta = { via: "api" | "web"; startedAt: number };

/** Catat hit yang gagal (saldo kurang / provider error) agar tampil di Hit Log. Tidak pernah memotong saldo. */
export async function logFailedHit(
  user: AppUser,
  input: { type?: unknown; code?: unknown; account_number?: unknown },
  status: number,
  meta: HitMeta,
) {
  try {
    const type = input.type === "ewallet" || input.type === "bank" ? input.type : null;
    const code = typeof input.code === "string" ? input.code.trim() : "";
    const account = typeof input.account_number === "string" ? input.account_number.trim() : "";
    if (!type || !code || !account || account.length > 40) return;
    const providerName = type === "ewallet" ? code : getBankName(code);
    await getPool().query(
      `INSERT INTO check_logs (user_id, check_type, code, provider_name, account_number_masked, charged_amount, result_status, latency_ms, http_status, via)
       VALUES ($1, $2, $3, $4, $5, 0, 'error', $6, $7, $8)`,
      [user.id, type, code.slice(0, 40), String(providerName).slice(0, 80), maskAccountNumber(account), Math.max(0, Date.now() - meta.startedAt), status, meta.via],
    );
  } catch (error) {
    console.error("[validate] gagal mencatat hit gagal", error);
  }
}

export async function performValidation(
  user: AppUser,
  input: { type?: unknown; code?: unknown; account_number?: unknown; initial?: unknown },
  meta: HitMeta = { via: "web", startedAt: Date.now() },
) {
  const type: ValidationType | null = input.type === "ewallet" || input.type === "bank" ? input.type : null;
  const code = typeof input.code === "string" ? input.code.trim() : "";
  const accountNumber = typeof input.account_number === "string" ? input.account_number.trim() : "";
  const initial = typeof input.initial === "string" ? input.initial.trim() : "";
  if (initial && !/^[A-Za-z][A-Za-z .]{0,19}$/.test(initial)) return validationError("Inisial hanya boleh huruf (maks. 20 karakter).", 400, "INVALID_INITIAL");
  if (!type) return validationError("type harus bernilai bank atau ewallet.", 400, "INVALID_TYPE");
  if (!accountNumber || accountNumber.length < 3 || accountNumber.length > 40 || !/^[0-9+ .-]+$/.test(accountNumber)) {
    return validationError("Nomor rekening harus berisi 3–40 karakter angka.", 400, "INVALID_ACCOUNT_NUMBER");
  }
  if (type === "ewallet" && !EWALLETS.some((item) => item.toLowerCase() === code.toLowerCase())) {
    return validationError("Kode e-wallet tidak didukung.", 400, "INVALID_EWALLET_CODE");
  }
  if (type === "bank" && !/^\d{3}$/.test(code)) {
    return validationError("Kode bank harus terdiri dari tiga digit.", 400, "INVALID_BANK_CODE");
  }
  const normalizedCode = type === "ewallet"
    ? EWALLETS.find((item) => item.toLowerCase() === code.toLowerCase())!
    : code;
  const settings = await getSettings();
  const price = type === "ewallet" ? settings.priceEwallet : settings.priceBank;
  const unlimitedNow = isUnlimitedActive(user.unlimited_until);
  // Pra-cek saldo hanya untuk akun tanpa paket unlimited (pengecekan final di dalam transaksi).
  if (!unlimitedNow && (!Number.isFinite(Number(user.balance)) || Number(user.balance) < price)) {
    return validationError("Saldo tidak mencukupi untuk melakukan pengecekan.", 402, "INSUFFICIENT_BALANCE");
  }

  const bases = providerBases(type, type === "ewallet" ? process.env.EWALLET_API_BASE : process.env.BANK_API_BASE);
  const apiKey = providerApiKey(type, type === "ewallet" ? process.env.EWALLET_API_KEY : process.env.BANK_API_KEY);
  const call = await callProvider(bases, { code: normalizedCode, account_number: accountNumber, initial: initial || undefined, apiKey });
  if (call.kind === "network") {
    console.error("[validate] provider tidak dapat dihubungi", { type, attempts: call.attempts });
    return validationError("Layanan validasi sedang tidak dapat dihubungi. Saldo tidak dipotong.", 502, "UPSTREAM_UNAVAILABLE", call.detail);
  }
  const normalized = normalizeProviderResponse(call.payload, call.status, call.jsonBody, { type, initial });
  if (normalized.verdict === "error") {
    console.error("[validate] respons provider tidak konklusif", { type, status: call.status, base: call.baseUsed, body: redactSecret(JSON.stringify(call.payload), apiKey).slice(0, 300) });
    return validationError(
      call.status >= 400 ? "Layanan validasi menolak permintaan. Saldo tidak dipotong." : "Respons layanan validasi tidak dikenali. Saldo tidak dipotong.",
      502, call.status >= 400 ? "UPSTREAM_ERROR" : "UPSTREAM_UNRECOGNIZED", `HTTP ${call.status}`,
    );
  }
  const verdict: Verdict = normalized.verdict;

  try {
    const outcome = await inTransaction(async (client) => {
      const locked = await client.query<{ balance: string; unlimited_until: Date | string | null }>(
        "SELECT balance, unlimited_until FROM users WHERE id = $1 AND status = 'active' FOR UPDATE",
        [user.id],
      );
      const row = locked.rows[0];
      if (!row) return { kind: "denied" as const };
      const decision = decideBilling({
        verdict, unlimitedActive: isUnlimitedActive(row.unlimited_until), balance: Number(row.balance), price,
      });
      if (!decision.ok) return { kind: "denied" as const };
      const providerName = type === "ewallet" ? normalizedCode : getBankName(normalizedCode);
      let newBalance = row.balance;
      if (decision.charge > 0) {
        const debit = await client.query<{ balance: string }>(
          "UPDATE users SET balance = balance - $2 WHERE id = $1 RETURNING balance",
          [user.id, decision.charge],
        );
        newBalance = debit.rows[0].balance;
        await client.query(
          `INSERT INTO balance_ledger (user_id, delta, balance_after, kind, note)
           VALUES ($1, $2, $3, 'check', $4)`,
          [user.id, -decision.charge, newBalance, `Validasi ${type === "bank" ? "bank" : "e-wallet"} ${providerName} (${verdict === "valid" ? "valid" : "tidak valid"})`],
        );
      }
      await client.query(
        `INSERT INTO check_logs (user_id, check_type, code, provider_name, account_number_masked, charged_amount, result_status, result_name, latency_ms, http_status, via)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 200, $10)`,
        [user.id, type, normalizedCode, providerName, maskAccountNumber(accountNumber), decision.charge, verdict,
          typeof normalized.name === "string" ? normalized.name.slice(0, 120) : null, Math.max(0, Date.now() - meta.startedAt), meta.via],
      );
      return { kind: "ok" as const, charge: decision.charge, balance: newBalance, unlimited: decision.unlimited, until: row.unlimited_until, providerName };
    });
    if (outcome.kind === "denied") return validationError("Saldo tidak mencukupi atau akun tidak aktif.", 402, "INSUFFICIENT_BALANCE");
    return {
      ok: true as const,
      data: call.payload,
      verdict,
      name: normalized.name,
      message: normalized.message,
      accountType: normalized.accountType,
      initialMatch: normalized.initialMatch,
      billed: outcome.charge,
      balance: Number(outcome.balance),
      unlimited: outcome.unlimited,
      unlimitedUntil: outcome.unlimited && outcome.until ? new Date(outcome.until).toISOString() : null,
      providerName: outcome.providerName,
      type,
      code: normalizedCode,
      initial: initial || null,
    };
  } catch (error) {
    console.error("[validate] pencatatan saldo gagal", error);
    return validationError("Pengecekan selesai, tetapi pencatatan saldo gagal. Hubungi admin sebelum mengulang.", 500, "BILLING_FAILED");
  }
}
