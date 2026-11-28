import { createHash } from "node:crypto";

/** Connection string DB. Mendukung integrasi Vercel Storage (Neon/Supabase/Postgres) yang otomatis mengisi variabel ini. */
export function databaseUrl(): string {
  const url =
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.POSTGRES_PRISMA_URL ||
    process.env.DATABASE_URL_UNPOOLED ||
    process.env.POSTGRES_URL_NON_POOLING ||
    "";
  if (!url) {
    throw new Error("Database belum terhubung. Di Vercel: Storage → Create/Connect Neon (Postgres) lalu Redeploy, atau isi DATABASE_URL.");
  }
  return url.trim();
}

/** Login admin: ADMIN_USERNAME (mis. "admin") atau ADMIN_EMAIL. */
export function adminLogin(): string {
  return (process.env.ADMIN_USERNAME || process.env.ADMIN_EMAIL || "").trim().toLowerCase();
}

/** AUTH_SECRET opsional: bila kosong diturunkan otomatis dari connection string DB (rahasia & stabil antar deploy). */
export function authSecret(): string {
  const explicit = process.env.AUTH_SECRET?.trim();
  if (explicit && explicit.length >= 32) return explicit;
  return createHash("sha256").update(`validasirekening:auth:${databaseUrl()}`).digest("hex");
}
