/**
 * Modul murni (tanpa DB / Next) untuk berbicara dengan provider validasi:
 * - daftar URL kandidat (+ fallback http<->https),
 * - pemanggilan dengan timeout & diagnosis error jaringan,
 * - normalisasi respons provider -> valid / invalid / error,
 * - keputusan penagihan.
 */

export type ValidationType = "bank" | "ewallet";
export type Verdict = "valid" | "invalid" | "error";

export type Normalized = {
  verdict: Verdict;
  name: string | null;
  message: string | null;
  accountType: string | null;
  initialMatch: boolean | null;
};

export type ProviderCall =
  | { kind: "response"; status: number; payload: unknown; jsonBody: boolean; baseUsed: string }
  | { kind: "network"; detail: string; attempts: { base: string; detail: string }[] };

const DEFAULT_BASES: Record<ValidationType, string[]> = {
  ewallet: ["http://node.bimxyz.my.id:3128/api/validate"],
  // Port non-standar (3143) hampir pasti HTTP biasa; https:// di sana menyebabkan "tidak dapat dihubungi".
  bank: ["http://node.bimxyz.my.id:3143/api/validate", "https://node.bimxyz.my.id:3143/api/validate"],
};

/**
 * API key provider (query param `api_key`). Prioritas: env (EWALLET_API_KEY / BANK_API_KEY) -> default bawaan.
 * Disarankan menaruh key di environment variable Vercel agar tidak ikut ter-commit ke repo.
 */
const DEFAULT_API_KEYS: Record<ValidationType, string> = {
  ewallet: "a88683974ea7f66bdfbb7906219f7f49",
  bank: "",
};

export function providerApiKey(type: ValidationType, envValue?: string | null): string {
  return envValue?.trim() || DEFAULT_API_KEYS[type];
}

/** Samarkan api key pada teks apa pun (log / diagnosa) sebelum ditampilkan. */
export function redactSecret(text: string, secret?: string | null): string {
  if (!secret) return text;
  return text.split(secret).join("***");
}

function swapScheme(base: string) {
  if (base.startsWith("https://")) return `http://${base.slice(8)}`;
  if (base.startsWith("http://")) return `https://${base.slice(7)}`;
  return base;
}

/** Urutan kandidat: env (jika ada) -> default; tiap kandidat diikuti versi skema sebaliknya; tanpa duplikat. */
export function providerBases(type: ValidationType, envValue?: string | null): string[] {
  const seeds = [envValue?.trim() || "", ...DEFAULT_BASES[type]].filter(Boolean);
  const out: string[] = [];
  for (const seed of seeds) {
    for (const candidate of [seed, swapScheme(seed)]) {
      try { new URL(candidate); } catch { continue; }
      if (!out.includes(candidate)) out.push(candidate);
    }
  }
  return out;
}

export function describeFetchError(error: unknown): string {
  if (error && typeof error === "object") {
    const e = error as { name?: string; code?: string; cause?: { code?: string; message?: string } };
    if (e.name === "TimeoutError" || e.name === "AbortError") return "TIMEOUT";
    if (e.cause?.code) return String(e.cause.code);
    if (e.code) return String(e.code);
    if (e.cause?.message) return String(e.cause.message).slice(0, 60);
    if (e.name) return String(e.name);
  }
  return "FETCH_FAILED";
}

export async function callProvider(
  bases: string[],
  params: { code: string; account_number: string; initial?: string; apiKey?: string },
  opts: { timeoutMs?: number; fetchImpl?: typeof fetch } = {},
): Promise<ProviderCall> {
  const timeoutMs = opts.timeoutMs ?? 7000;
  const doFetch = opts.fetchImpl ?? fetch;
  const attempts: { base: string; detail: string }[] = [];
  for (const base of bases) {
    const url = new URL(base);
    url.searchParams.set("code", params.code);
    url.searchParams.set("account_number", params.account_number);
    if (params.initial) url.searchParams.set("initial", params.initial);
    if (params.apiKey) url.searchParams.set("api_key", params.apiKey);
    try {
      const response = await doFetch(url, {
        method: "GET",
        headers: { accept: "application/json" },
        cache: "no-store",
        signal: AbortSignal.timeout(timeoutMs),
      });
      const text = await response.text();
      let payload: unknown;
      let jsonBody = true;
      try { payload = JSON.parse(text); } catch { payload = { message: text.slice(0, 500) }; jsonBody = false; }
      return { kind: "response", status: response.status, payload, jsonBody, baseUsed: base };
    } catch (error) {
      attempts.push({ base, detail: describeFetchError(error) });
    }
  }
  return { kind: "network", detail: attempts.map((a) => a.detail).join(", ") || "NO_BASE", attempts };
}

/* ------------------------------ normalisasi ------------------------------ */

const NAME_KEYS = [
  "account_name", "accountname", "holder_name", "account_holder", "accountholder", "owner_name",
  "beneficiary_name", "nama_rekening", "nama_pemilik", "nama", "fullname", "full_name", "name",
];
const FLAG_KEYS = ["valid", "is_valid", "isvalid", "exists", "found", "account_exists"];
const STATUS_KEYS = ["success", "status", "result", "state"];
const MESSAGE_KEYS = ["message", "msg", "error", "detail", "reason", "description"];
const BAD_STATUS = new Set(["false", "fail", "failed", "error", "invalid", "not_found", "notfound", "gagal"]);
// Masalah autentikasi / kuota / rate limit di sisi provider: BUKAN berarti rekening tidak valid -> tidak boleh ditagih.
const PROVIDER_FAULT_RE = /(api[\s_-]*key|apikey|unauthori[sz]ed|forbidden|access\s*denied|token|quota|kuota|rate\s*limit|too\s*many\s*requests|limit\s*(exceeded|tercapai)|expired|kadaluarsa|saldo\s*(provider|habis|tidak\s*cukup))/i;
const INVALID_RE = /(tidak\s*valid|not\s*valid|invalid\s*(account|number|rekening|wallet|e-?wallet)|(account|akun|rekening|wallet)\s*(not\s*found|does\s*not\s*exist|tidak\s*(ditemukan|valid|terdaftar))|tidak\s*ditemukan|not\s*found|belum\s*terdaftar|unregistered)/i;

type Flat = Map<string, unknown>;

function flatten(payload: unknown): Flat {
  const flat: Flat = new Map();
  const queue: { value: unknown; depth: number }[] = [{ value: payload, depth: 0 }];
  while (queue.length) {
    const { value, depth } = queue.shift()!;
    if (Array.isArray(value)) {
      if (depth < 4) value.slice(0, 5).forEach((item) => queue.push({ value: item, depth: depth + 1 }));
      continue;
    }
    if (!value || typeof value !== "object") continue;
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      const k = key.toLowerCase();
      if (!flat.has(k)) flat.set(k, child);
      if (child && typeof child === "object" && depth < 4) queue.push({ value: child, depth: depth + 1 });
    }
  }
  return flat;
}

function cleanName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const name = value.replace(/\s+/g, " ").trim();
  if (!name || name.length > 120) return null;
  if (/^(null|undefined|n\/a|na|-+|\*+)$/i.test(name)) return null;
  return name;
}

function firstString(flat: Flat, keys: string[]): string | null {
  for (const key of keys) {
    const value = flat.get(key);
    if (typeof value === "string" && value.trim()) return value.trim().slice(0, 200);
  }
  return null;
}

function statusSignal(flat: Flat): "ok" | "bad" | null {
  for (const key of STATUS_KEYS) {
    const value = flat.get(key);
    if (value === true) return "ok";
    if (value === false) return "bad";
    if (typeof value === "string") {
      const v = value.trim().toLowerCase();
      if (BAD_STATUS.has(v)) return "bad";
      if (["success", "ok", "valid", "true", "berhasil", "found"].includes(v)) return "ok";
    }
  }
  return null;
}

/** Cocokkan inisial dengan nama (mendukung nama tersamar "STEXXX" dan inisial per kata "go" -> "Gede Oka"). */
export function matchInitial(name: string | null, initial: string | null | undefined): boolean | null {
  const wanted = (initial ?? "").toLowerCase().replace(/[^a-z]/g, "");
  if (!wanted) return null;
  if (!name) return null;
  const visible = name.replace(/[x*•]{2,}\s*$/i, "").trim();
  const letters = visible.toLowerCase().replace(/[^a-z]/g, "");
  if (!letters) return null;
  const n = Math.min(letters.length, wanted.length);
  if (n > 0 && letters.slice(0, n) === wanted.slice(0, n)) return true;
  const wordInitials = visible.toLowerCase().split(/\s+/).map((w) => w.replace(/[^a-z]/g, "")[0] ?? "").join("");
  const m = Math.min(wordInitials.length, wanted.length);
  return m > 0 && wordInitials.slice(0, m) === wanted.slice(0, m);
}

export function normalizeProviderResponse(
  payload: unknown,
  httpStatus: number,
  jsonBody: boolean,
  ctx: { type: ValidationType; initial?: string | null },
): Normalized {
  const flat = flatten(payload);
  const message = firstString(flat, MESSAGE_KEYS);
  // Teks non-JSON (mis. halaman HTML 404 dari endpoint salah) tidak boleh dianggap "akun tidak valid".
  const providerFault = [401, 402, 403, 429].includes(httpStatus) || (message ? PROVIDER_FAULT_RE.test(message) : false);
  if (providerFault && !NAME_KEYS.some((k) => cleanName(flat.get(k)))) {
    return { verdict: "error", name: null, message: message ?? "Provider menolak permintaan (autentikasi/kuota).", accountType: null, initialMatch: null };
  }
  const messageIsInvalid = message && jsonBody ? INVALID_RE.test(message) : false;
  const flagValue = FLAG_KEYS.map((k) => flat.get(k)).find((v) => typeof v === "boolean") as boolean | undefined;
  const signal = statusSignal(flat);
  const name = NAME_KEYS.map((k) => cleanName(flat.get(k))).find(Boolean) ?? null;
  const typeField = flat.get("type");
  const accountType = typeof typeField === "string" && typeField.trim() && typeField.length <= 40
    ? typeField.trim()
    : ctx.type === "bank" ? "bank_account" : "wallet_account";

  const make = (verdict: Verdict, msg: string | null, n: string | null = null): Normalized => ({
    verdict, name: n, message: msg, accountType, initialMatch: verdict === "valid" ? matchInitial(n, ctx.initial) : null,
  });
  const invalidText = ctx.type === "bank" ? "Rekening bank tidak valid" : "E-wallet account tidak valid";

  if (flagValue === false) return make("invalid", message ?? invalidText);
  if (name && !messageIsInvalid && signal !== "bad" && httpStatus < 400) return make("valid", message, name);
  if (name && !messageIsInvalid && signal === "ok") return make("valid", message, name);
  if (messageIsInvalid) return make("invalid", message);
  if (jsonBody && (httpStatus === 404 || httpStatus === 422)) return make("invalid", message ?? invalidText);
  return make("error", message ?? "Format respons provider tidak dikenali.");
}

/* -------------------------------- penagihan ------------------------------- */

export type BillingDecision =
  | { ok: true; charge: number; unlimited: boolean }
  | { ok: false; reason: "INSUFFICIENT_BALANCE" | "NOT_CONCLUSIVE" };

/**
 * - respons tidak konklusif (error) -> tidak ditagih
 * - paket unlimited aktif -> Rp0 untuk valid MAUPUN tidak valid
 * - selain itu -> tarif normal untuk valid maupun tidak valid
 */
export function decideBilling(input: { verdict: Verdict; unlimitedActive: boolean; balance: number; price: number }): BillingDecision {
  if (input.verdict === "error") return { ok: false, reason: "NOT_CONCLUSIVE" };
  if (input.unlimitedActive) return { ok: true, charge: 0, unlimited: true };
  if (!Number.isFinite(input.balance) || input.balance < input.price) return { ok: false, reason: "INSUFFICIENT_BALANCE" };
  return { ok: true, charge: input.price, unlimited: false };
}

export function isUnlimitedActive(until: Date | string | null | undefined, now = Date.now()): boolean {
  if (!until) return false;
  const t = new Date(until).getTime();
  return Number.isFinite(t) && t > now;
}
