import { Pool, type PoolClient } from "pg";
import { compare, hash } from "bcryptjs";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { adminLogin, databaseUrl } from "@/lib/env";

export type AppUser = {
  id: string;
  name: string;
  email: string;
  role: "user" | "admin";
  status: "active" | "suspended";
  balance: string;
  api_key_prefix: string;
  created_at: Date | string;
  unlimited_until?: Date | string | null;
  pw_changed_at?: Date | string | null;
};

/** Kolom user yang dipakai di seluruh aplikasi (tanpa password_hash / api_key_hash). */
export const USER_COLUMNS = "id, name, email, role, status, balance, api_key_prefix, created_at, unlimited_until, pw_changed_at";

const globalPool = globalThis as typeof globalThis & { __vrPool?: Pool; __vrSchema?: Promise<void> };

export function getPool() {
  const connectionString = databaseUrl();
  if (!globalPool.__vrPool) {
    const local = /@(localhost|127\.0\.0\.1)/.test(connectionString);
    globalPool.__vrPool = new Pool({
      connectionString,
      ...(!local && !/sslmode=/.test(connectionString) ? { ssl: { rejectUnauthorized: false } } : {}),
      max: 5,
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 10_000,
      allowExitOnIdle: true,
    });
  }
  return globalPool.__vrPool;
}

export async function ensureSchema() {
  if (!globalPool.__vrSchema) {
    globalPool.__vrSchema = (async () => {
      const pool = getPool();
      await pool.query(`
        CREATE TABLE IF NOT EXISTS users (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          name TEXT NOT NULL,
          email TEXT NOT NULL UNIQUE,
          password_hash TEXT NOT NULL,
          role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
          status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
          balance BIGINT NOT NULL DEFAULT 0 CHECK (balance >= 0),
          api_key_hash TEXT NOT NULL UNIQUE,
          api_key_prefix TEXT NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE TABLE IF NOT EXISTS balance_ledger (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          user_id UUID NOT NULL REFERENCES users(id),
          delta BIGINT NOT NULL,
          balance_after BIGINT NOT NULL,
          kind TEXT NOT NULL,
          note TEXT,
          actor_id UUID REFERENCES users(id),
          reference_id UUID,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE INDEX IF NOT EXISTS balance_ledger_user_created_idx ON balance_ledger(user_id, created_at DESC);
        CREATE TABLE IF NOT EXISTS topup_requests (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          user_id UUID NOT NULL REFERENCES users(id),
          amount BIGINT NOT NULL CHECK (amount > 0),
          note TEXT,
          status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
          reviewed_by UUID REFERENCES users(id),
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          reviewed_at TIMESTAMPTZ
        );
        CREATE INDEX IF NOT EXISTS topup_status_created_idx ON topup_requests(status, created_at DESC);
        CREATE TABLE IF NOT EXISTS check_logs (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          user_id UUID NOT NULL REFERENCES users(id),
          check_type TEXT NOT NULL CHECK (check_type IN ('bank', 'ewallet')),
          code TEXT NOT NULL,
          provider_name TEXT NOT NULL,
          account_number_masked TEXT NOT NULL,
          charged_amount BIGINT NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE INDEX IF NOT EXISTS check_logs_user_created_idx ON check_logs(user_id, created_at DESC);
        CREATE TABLE IF NOT EXISTS app_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      `);
      // Migrasi aman (idempoten) untuk database yang sudah berjalan.
      await pool.query(`
        ALTER TABLE users ADD COLUMN IF NOT EXISTS unlimited_until TIMESTAMPTZ;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS pw_changed_at TIMESTAMPTZ;
        ALTER TABLE check_logs ADD COLUMN IF NOT EXISTS result_status TEXT;
        ALTER TABLE check_logs ADD COLUMN IF NOT EXISTS result_name TEXT;
        ALTER TABLE check_logs ADD COLUMN IF NOT EXISTS latency_ms INTEGER;
        ALTER TABLE check_logs ADD COLUMN IF NOT EXISTS http_status INTEGER;
        ALTER TABLE check_logs ADD COLUMN IF NOT EXISTS via TEXT;
        CREATE INDEX IF NOT EXISTS check_logs_created_idx ON check_logs(created_at DESC);
      `);
      await seedAdmin();
    })().catch((error) => {
      globalPool.__vrSchema = undefined;
      throw error;
    });
  }
  return globalPool.__vrSchema;
}

async function seedAdmin() {
  const login = adminLogin();
  const password = process.env.ADMIN_PASSWORD;
  if (!login || !password) return;
  if (password.length < 8) throw new Error("ADMIN_PASSWORD minimal 8 karakter.");
  const pool = getPool();
  const existing = await pool.query<{ id: string; password_hash: string }>("SELECT id, password_hash FROM users WHERE email = $1", [login]);
  const row = existing.rows[0];
  if (row) {
    // Password yang diganti admin lewat menu Profil TIDAK ditimpa env. Untuk reset paksa:
    // set ADMIN_FORCE_RESET=true + ADMIN_PASSWORD baru di Vercel, redeploy, lalu hapus ADMIN_FORCE_RESET.
    const force = process.env.ADMIN_FORCE_RESET === "true" && !(await compare(password, row.password_hash));
    await pool.query(
      `UPDATE users SET role = 'admin', status = 'active'${force ? ", password_hash = $2" : ""} WHERE id = $1`,
      force ? [row.id, await hash(password, 12)] : [row.id],
    );
    return;
  }
  const apiKey = `cd_live_${randomBytes(32).toString("base64url")}`;
  const apiKeyHash = createHash("sha256").update(apiKey).digest("hex");
  await pool.query(
    `INSERT INTO users (name, email, password_hash, role, api_key_hash, api_key_prefix)
     VALUES ($1, $2, $3, 'admin', $4, $5)`,
    [process.env.ADMIN_NAME?.trim() || "Admin", login, await hash(password, 12), apiKeyHash, apiKey.slice(0, 16)],
  );
}

export async function inTransaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export function newId() {
  return randomUUID();
}

export function maskAccountNumber(value: string) {
  const digits = value.replace(/\s+/g, "");
  return digits.length <= 4 ? "•".repeat(digits.length) : `${"•".repeat(Math.max(4, digits.length - 4))}${digits.slice(-4)}`;
}

export function safeUser(user: AppUser) {
  const until = user.unlimited_until ? new Date(user.unlimited_until) : null;
  const unlimitedActive = Boolean(until && until.getTime() > Date.now());
  return {
    unlimitedActive,
    unlimitedUntil: unlimitedActive ? until!.toISOString() : null,
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    status: user.status,
    balance: Number(user.balance),
    apiKeyPrefix: user.api_key_prefix,
    createdAt: user.created_at,
  };
}
