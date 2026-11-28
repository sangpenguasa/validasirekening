import { createHash, randomBytes } from "node:crypto";
import { currentUser } from "@/lib/auth";
import { ensureSchema, getPool } from "@/lib/db";
import { fail, json } from "@/lib/http";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const user = await currentUser(request);
  if (!user) return fail("Silakan login kembali.", 401);
  try {
    await ensureSchema();
    const apiKey = `cd_live_${randomBytes(32).toString("base64url")}`;
    const apiKeyHash = createHash("sha256").update(apiKey).digest("hex");
    const prefix = apiKey.slice(0, 16);
    await getPool().query("UPDATE users SET api_key_hash = $2, api_key_prefix = $3 WHERE id = $1", [user.id, apiKeyHash, prefix]);
    return json({ apiKey, apiKeyPrefix: prefix });
  } catch {
    return fail("API key tidak berhasil diperbarui.", 500);
  }
}
