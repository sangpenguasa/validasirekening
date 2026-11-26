import { getPool, inTransaction, maskAccountNumber, type AppUser } from "@/lib/db";
import { EWALLETS, getBankName } from "@/lib/banks";
import { getSettings } from "@/lib/settings";

export type ValidationType = "bank" | "ewallet";

function providerUrl(type: ValidationType, code: string, accountNumber: string, initial: string) {
  const base = type === "ewallet"
    ? process.env.EWALLET_API_BASE ?? "http://node.bimxyz.my.id:3128/api/validate"
    : process.env.BANK_API_BASE ?? "https://node.bimxyz.my.id:3143/api/validate";
  const url = new URL(base);
  url.searchParams.set("code", code);
  url.searchParams.set("account_number", accountNumber);
  if (initial) url.searchParams.set("initial", initial);
  return url;
}

function validationError(error: string, status: number, code: string) {
  return { ok: false as const, error, status, code };
}

export async function performValidation(
  user: AppUser,
  input: { type?: unknown; code?: unknown; account_number?: unknown; initial?: unknown },
) {
  const type = input.type === "ewallet" || input.type === "bank" ? input.type : null;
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
  const balanceNow = Number(user.balance);
  if (!Number.isFinite(balanceNow) || balanceNow < price) {
    return validationError("Saldo tidak mencukupi untuk melakukan pengecekan.", 402, "INSUFFICIENT_BALANCE");
  }

  let upstream: Response;
  let payload: unknown;
  try {
    upstream = await fetch(providerUrl(type, normalizedCode, accountNumber, initial), {
      method: "GET",
      headers: { accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    const text = await upstream.text();
    try { payload = JSON.parse(text); } catch { payload = { message: text.slice(0, 500) }; }
  } catch {
    return validationError("Layanan validasi sedang tidak dapat dihubungi. Saldo tidak dipotong.", 502, "UPSTREAM_UNAVAILABLE");
  }
  if (!upstream.ok) {
    return validationError("Layanan validasi menolak permintaan. Saldo tidak dipotong.", 502, "UPSTREAM_ERROR");
  }

  try {
    const charged = await inTransaction(async (client) => {
      const debit = await client.query<{ balance: string }>(
        `UPDATE users SET balance = balance - $2
         WHERE id = $1 AND status = 'active' AND balance >= $2
         RETURNING balance`,
        [user.id, price],
      );
      if (!debit.rows[0]) return null;
      const newBalance = debit.rows[0].balance;
      const providerName = type === "ewallet"
        ? normalizedCode
        : getBankName(normalizedCode);
      await client.query(
        `INSERT INTO balance_ledger (user_id, delta, balance_after, kind, note)
         VALUES ($1, $2, $3, 'check', $4)`,
        [user.id, -price, newBalance, `Validasi ${type === "bank" ? "bank" : "e-wallet"} ${providerName}`],
      );
      await client.query(
        `INSERT INTO check_logs (user_id, check_type, code, provider_name, account_number_masked, charged_amount)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [user.id, type, normalizedCode, providerName, maskAccountNumber(accountNumber), price],
      );
      return newBalance;
    });
    if (charged === null) return validationError("Saldo tidak mencukupi atau akun tidak aktif.", 402, "INSUFFICIENT_BALANCE");
    return {
      ok: true as const,
      data: payload,
      billed: price,
      balance: Number(charged),
      type,
      code: normalizedCode,
      initial: initial || null,
    };
  } catch {
    return validationError("Pengecekan selesai, tetapi pencatatan saldo gagal. Hubungi admin sebelum mengulang.", 500, "BILLING_FAILED");
  }
}
