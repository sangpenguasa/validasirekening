import { currentUser } from "@/lib/auth";
import { safeUser } from "@/lib/db";
import { json } from "@/lib/http";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const user = await currentUser(request);
  return user ? json({ user: safeUser(user) }) : json({ user: null }, 401);
}
