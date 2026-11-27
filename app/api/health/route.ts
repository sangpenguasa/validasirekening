import { json } from "@/lib/http";

export async function GET() {
  return json({ status: "ok", service: "validasi-rekening" });
}
