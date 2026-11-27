import { getPool } from "@/lib/db";

export type MaintenanceScope = "api" | "all";

export type Maintenance = {
  /** Saklar yang diatur admin. */
  enabled: boolean;
  /** "api" = hanya akses via API key; "all" = juga cek lewat web (login). */
  scope: MaintenanceScope;
  message: string;
  /** ISO string perkiraan selesai (opsional). Setelah lewat, maintenance otomatis berakhir. */
  until: string | null;
};

export type MaintenanceState = Maintenance & {
  /** true bila enabled dan belum melewati `until`. */
  active: boolean;
};

export const DEFAULT_MAINTENANCE_MESSAGE = "API sedang dalam pemeliharaan. Silakan coba lagi beberapa saat lagi.";
const MAX_MESSAGE = 300;

const KEYS = ["maintenance_enabled", "maintenance_scope", "maintenance_message", "maintenance_until"] as const;

function evaluate(base: Maintenance): MaintenanceState {
  const untilMs = base.until ? new Date(base.until).getTime() : NaN;
  const expired = Number.isFinite(untilMs) && untilMs <= Date.now();
  return { ...base, active: base.enabled && !expired };
}

/** Baca status maintenance. Gagal baca DB = dianggap tidak maintenance (jangan memblokir layanan). */
export async function getMaintenance(): Promise<MaintenanceState> {
  const base: Maintenance = { enabled: false, scope: "api", message: DEFAULT_MAINTENANCE_MESSAGE, until: null };
  try {
    const rows = await getPool().query<{ key: string; value: string }>(
      "SELECT key, value FROM app_settings WHERE key = ANY($1::text[])",
      [KEYS as unknown as string[]],
    );
    for (const { key, value } of rows.rows) {
      if (key === "maintenance_enabled") base.enabled = value === "1";
      if (key === "maintenance_scope") base.scope = value === "all" ? "all" : "api";
      if (key === "maintenance_message" && value.trim()) base.message = value.trim().slice(0, MAX_MESSAGE);
      if (key === "maintenance_until") base.until = value && Number.isFinite(new Date(value).getTime()) ? new Date(value).toISOString() : null;
    }
  } catch { /* tabel belum ada / DB error: anggap normal */ }
  return evaluate(base);
}

export async function saveMaintenance(input: { enabled: boolean; scope: MaintenanceScope; message: string; until: string | null }) {
  const message = input.message.trim().slice(0, MAX_MESSAGE) || DEFAULT_MAINTENANCE_MESSAGE;
  const entries: [string, string][] = [
    ["maintenance_enabled", input.enabled ? "1" : "0"],
    ["maintenance_scope", input.scope === "all" ? "all" : "api"],
    ["maintenance_message", message],
    ["maintenance_until", input.until ?? ""],
  ];
  const pool = getPool();
  for (const [key, value] of entries) {
    await pool.query(
      "INSERT INTO app_settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value",
      [key, value],
    );
  }
  return getMaintenance();
}

/** Versi publik (aman dikirim ke browser / respons API). */
export function publicMaintenance(state: MaintenanceState) {
  return { active: state.active, scope: state.scope, message: state.message, until: state.until };
}

/** Apakah request ini diblokir? Admin selalu lolos agar bisa menguji. */
export function isBlockedByMaintenance(state: MaintenanceState, opts: { viaApiKey: boolean; role: "user" | "admin" }) {
  if (!state.active || opts.role === "admin") return false;
  return state.scope === "all" || opts.viaApiKey;
}
