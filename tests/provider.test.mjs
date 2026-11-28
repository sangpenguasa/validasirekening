import http from "node:http";
import assert from "node:assert/strict";
import { providerApiKey, redactSecret, providerBases, callProvider, normalizeProviderResponse as N, decideBilling, matchInitial, isUnlimitedActive } from "../lib/provider.ts";

let pass = 0; const t = (name, fn) => Promise.resolve().then(fn).then(() => { pass++; console.log("ok  -", name); }, (e) => { console.log("FAIL-", name, "\n   ", e.message); process.exitCode = 1; });

// ---- normalizer
await t("valid: flat account_name", () => { const r = N({ success: true, account_name: "STEXXX", type: "wallet_account" }, 200, true, { type: "ewallet" }); assert.equal(r.verdict, "valid"); assert.equal(r.name, "STEXXX"); assert.equal(r.accountType, "wallet_account"); });
await t("valid: nested data.name", () => { const r = N({ status: "success", data: { name: "BUDI SANTOSO" } }, 200, true, { type: "bank" }); assert.equal(r.verdict, "valid"); assert.equal(r.name, "BUDI SANTOSO"); assert.equal(r.accountType, "bank_account"); });
await t("valid: bank_name tidak dianggap nama pemilik", () => { const r = N({ data: { bank_name: "Bank BRI", account_name: "ANI" } }, 200, true, { type: "bank" }); assert.equal(r.name, "ANI"); });
await t("invalid: valid=false", () => { const r = N({ valid: false }, 200, true, { type: "ewallet" }); assert.equal(r.verdict, "invalid"); assert.match(r.message, /tidak valid/i); });
await t("invalid: pesan 'E-wallet account tidak valid' (HTTP 200, success false)", () => { const r = N({ success: false, message: "E-wallet account tidak valid" }, 200, true, { type: "ewallet" }); assert.equal(r.verdict, "invalid"); assert.equal(r.message, "E-wallet account tidak valid"); });
await t("invalid: HTTP 404 JSON", () => { const r = N({ error: "Account not found" }, 404, true, { type: "bank" }); assert.equal(r.verdict, "invalid"); });
await t("invalid: HTTP 422 JSON tanpa pesan", () => { const r = N({}, 422, true, { type: "bank" }); assert.equal(r.verdict, "invalid"); });
await t("error: HTTP 404 non-JSON (endpoint salah) TIDAK dianggap invalid", () => { const r = N({ message: "<html>Not Found</html>" }, 404, false, { type: "bank" }); assert.equal(r.verdict, "error"); });
await t("error: HTTP 200 non-JSON bertuliskan 'tidak valid' tetap error", () => { assert.equal(N({ message: "akun tidak valid" }, 200, false, { type: "bank" }).verdict, "error"); });
await t("error: 500 JSON tanpa info", () => { const r = N({ message: "Internal error" }, 500, true, { type: "bank" }); assert.equal(r.verdict, "error"); });
await t("error: format tak dikenal", () => { const r = N({ foo: 1 }, 200, true, { type: "bank" }); assert.equal(r.verdict, "error"); });
await t("error: success:false + pesan non-invalid", () => { const r = N({ success: false, message: "Rate limit exceeded" }, 200, true, { type: "bank" }); assert.equal(r.verdict, "error"); });
await t("name 'null' diabaikan", () => { const r = N({ account_name: "null" }, 200, true, { type: "bank" }); assert.equal(r.verdict, "error"); });

// ---- inisial
await t("inisial: prefix nama tersamar", () => { assert.equal(matchInitial("STEXXX", "ste"), true); assert.equal(matchInitial("STEXXX", "st"), true); assert.equal(matchInitial("STEXXX", "ab"), false); });
await t("inisial: inisial per kata", () => { assert.equal(matchInitial("GEDE OKA", "go"), true); assert.equal(matchInitial("GEDE OKA", "gx"), false); });
await t("inisial: kosong -> null", () => { assert.equal(matchInitial("ANI", ""), null); assert.equal(matchInitial("ANI", null), null); });
await t("inisial masuk ke hasil valid", () => { const r = N({ account_name: "STEXXX" }, 200, true, { type: "ewallet", initial: "go" }); assert.equal(r.initialMatch, false); const r2 = N({ account_name: "STEXXX" }, 200, true, { type: "ewallet", initial: "st" }); assert.equal(r2.initialMatch, true); });

// ---- billing
await t("billing: normal valid & invalid ditagih", () => { assert.deepEqual(decideBilling({ verdict: "valid", unlimitedActive: false, balance: 500, price: 100 }), { ok: true, charge: 100, unlimited: false }); assert.deepEqual(decideBilling({ verdict: "invalid", unlimitedActive: false, balance: 500, price: 100 }), { ok: true, charge: 100, unlimited: false }); });
await t("billing: unlimited Rp0 valid & invalid, walau saldo 0", () => { for (const v of ["valid", "invalid"]) assert.deepEqual(decideBilling({ verdict: v, unlimitedActive: true, balance: 0, price: 100 }), { ok: true, charge: 0, unlimited: true }); });
await t("billing: error tidak pernah ditagih", () => { assert.equal(decideBilling({ verdict: "error", unlimitedActive: false, balance: 999, price: 100 }).ok, false); });
await t("billing: saldo kurang", () => { assert.deepEqual(decideBilling({ verdict: "valid", unlimitedActive: false, balance: 50, price: 100 }), { ok: false, reason: "INSUFFICIENT_BALANCE" }); });
await t("unlimited aktif/kedaluwarsa", () => { assert.equal(isUnlimitedActive(new Date(Date.now() + 1000)), true); assert.equal(isUnlimitedActive(new Date(Date.now() - 1000)), false); assert.equal(isUnlimitedActive(null), false); });

// ---- api key
await t("api key ewallet: default & override env", () => { assert.equal(providerApiKey("ewallet"), "a88683974ea7f66bdfbb7906219f7f49"); assert.equal(providerApiKey("ewallet", " abc "), "abc"); assert.equal(providerApiKey("bank"), ""); });
await t("redactSecret menyamarkan key", () => { assert.equal(redactSecret("x a88 y", "a88"), "x *** y"); });
await t("API key salah/kuota -> error (tidak ditagih), bukan invalid", () => {
  assert.equal(N({ success: false, message: "API key tidak valid" }, 200, true, { type: "ewallet" }).verdict, "error");
  assert.equal(N({ message: "Unauthorized" }, 401, true, { type: "ewallet" }).verdict, "error");
  assert.equal(N({ message: "Quota exceeded" }, 429, true, { type: "ewallet" }).verdict, "error");
});

// ---- bases
await t("bases bank: http default dulu, https sebagai cadangan", () => { const b = providerBases("bank", "https://node.bimxyz.my.id:3143/api/validate"); assert.equal(b[0], "https://node.bimxyz.my.id:3143/api/validate"); assert.ok(b.includes("http://node.bimxyz.my.id:3143/api/validate")); assert.equal(new Set(b).size, b.length); const d = providerBases("bank"); assert.equal(d[0], "http://node.bimxyz.my.id:3143/api/validate"); });
await t("bases: env tidak valid diabaikan", () => { assert.ok(providerBases("ewallet", "bukan url").length >= 1); });

// ---- jaringan: provider palsu HTTP biasa; base https:// harus gagal lalu jatuh ke http://
const seen = [];
const server = http.createServer((req, res) => { seen.push(req.url); if (new URL(req.url, "http://x").searchParams.get("api_key") === "bad") { res.statusCode = 401; res.setHeader("content-type", "application/json"); return res.end(JSON.stringify({ message: "Invalid API key" })); } const u = new URL(req.url, "http://x"); res.setHeader("content-type", "application/json"); if (u.searchParams.get("account_number") === "000") { res.statusCode = 404; return res.end(JSON.stringify({ message: "Account not found" })); } res.end(JSON.stringify({ success: true, account_name: "BUDI XXX", code: u.searchParams.get("code"), initial: u.searchParams.get("initial") })); });
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const port = server.address().port;
await t("fallback https->http berhasil (reproduksi bug bank)", async () => {
  const bases = providerBases("bank", `https://127.0.0.1:${port}/api/validate`).filter((b) => b.includes(String(port)));
  assert.equal(bases[0].startsWith("https://"), true);
  const r = await callProvider(bases, { code: "002", account_number: "5419", initial: "bu" }, { timeoutMs: 2000 });
  assert.equal(r.kind, "response"); assert.equal(r.baseUsed.startsWith("http://"), true);
  const n = N(r.payload, r.status, r.jsonBody, { type: "bank", initial: "bu" });
  assert.equal(n.verdict, "valid"); assert.equal(n.initialMatch, true);
  assert.ok(seen.some((u) => u.includes("initial=bu") && u.includes("code=002")));
});
await t("hanya https tanpa fallback -> network error (bukti penyebab lama)", async () => {
  const r = await callProvider([`https://127.0.0.1:${port}/api/validate`], { code: "002", account_number: "5419" }, { timeoutMs: 2000 });
  assert.equal(r.kind, "network"); console.log("      detail:", r.detail);
});
await t("akun tidak ada -> HTTP 404 JSON -> invalid", async () => {
  const r = await callProvider([`http://127.0.0.1:${port}/api/validate`], { code: "002", account_number: "000" }, { timeoutMs: 2000 });
  assert.equal(r.kind, "response"); assert.equal(N(r.payload, r.status, r.jsonBody, { type: "bank" }).verdict, "invalid");
});
await t("api_key ikut terkirim di query", async () => {
  const r = await callProvider([`http://127.0.0.1:${port}/api/validate`], { code: "DANA", account_number: "0812", apiKey: "k123" }, { timeoutMs: 2000 });
  assert.equal(r.kind, "response"); assert.ok(seen.some((u) => u.includes("api_key=k123") && u.includes("code=DANA") && u.includes("account_number=0812")));
});
await t("api_key ditolak provider -> verdict error", async () => {
  const r = await callProvider([`http://127.0.0.1:${port}/api/validate`], { code: "DANA", account_number: "0812", apiKey: "bad" }, { timeoutMs: 2000 });
  assert.equal(N(r.payload, r.status, r.jsonBody, { type: "ewallet" }).verdict, "error");
});
await t("port mati -> network ECONNREFUSED", async () => {
  const dead = http.createServer(); await new Promise((r) => dead.listen(0, "127.0.0.1", r)); const dp = dead.address().port; await new Promise((r) => dead.close(r));
  const r = await callProvider([`http://127.0.0.1:${dp}/api/validate`], { code: "x", account_number: "1" }, { timeoutMs: 2000 });
  assert.equal(r.kind, "network"); assert.equal(r.detail, "ECONNREFUSED");
});
server.close();
console.log(`\n${pass} test lulus`);
