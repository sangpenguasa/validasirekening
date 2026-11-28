export const EWALLETS = ["GOPAY", "DANA", "OVO", "ShopeePay", "LinkAja"] as const;

export const BANKS = [
  { code: "002", name: "Bank BRI" },
  { code: "008", name: "Bank Mandiri" },
  { code: "009", name: "Bank BNI" },
  { code: "011", name: "Bank Danamon" },
  { code: "013", name: "Bank Permata" },
  { code: "014", name: "Bank BCA" },
  { code: "016", name: "Bank Maybank Indonesia" },
  { code: "019", name: "Bank Panin" },
  { code: "022", name: "Bank CIMB Niaga" },
  { code: "023", name: "Bank UOB Indonesia" },
  { code: "028", name: "Bank OCBC NISP" },
  { code: "046", name: "Bank DBS Indonesia" },
  { code: "050", name: "Standard Chartered Bank" },
  { code: "069", name: "Bank of China" },
  { code: "095", name: "Bank JTrust Indonesia" },
  { code: "097", name: "Bank Mayapada" },
  { code: "110", name: "Bank BJB" },
  { code: "111", name: "Bank Jakarta / DKI" },
  { code: "112", name: "Bank BPD DIY" },
  { code: "113", name: "Bank Jateng" },
  { code: "114", name: "Bank Jatim" },
  { code: "116", name: "Bank Aceh Syariah" },
  { code: "117", name: "Bank Sumut" },
  { code: "118", name: "Bank Nagari" },
  { code: "119", name: "Bank Riau Kepri" },
  { code: "120", name: "Bank Sumsel Babel" },
  { code: "121", name: "Bank Lampung" },
  { code: "122", name: "Bank Kalsel" },
  { code: "123", name: "Bank Kalbar" },
  { code: "124", name: "Bank Kaltimtara" },
  { code: "125", name: "Bank Kalteng" },
  { code: "126", name: "Bank Sulselbar" },
  { code: "127", name: "Bank Sulutgo" },
  { code: "128", name: "Bank NTB" },
  { code: "129", name: "Bank BPD Bali" },
  { code: "130", name: "Bank NTT" },
  { code: "131", name: "Bank Maluku Malut" },
  { code: "132", name: "Bank Papua" },
  { code: "137", name: "Bank Banten" },
  { code: "147", name: "Bank Muamalat" },
  { code: "152", name: "Bank Shinhan" },
  { code: "200", name: "Bank BTN" },
  { code: "212", name: "Bank Woori Saudara" },
  { code: "213", name: "Bank SMBC Indonesia" },
  { code: "405", name: "Bank Victoria Syariah" },
  { code: "426", name: "Bank Mega" },
  { code: "441", name: "Bank KB Bukopin" },
  { code: "451", name: "Bank Syariah Indonesia" },
  { code: "472", name: "Bank Saqu" },
  { code: "484", name: "Bank KEB Hana Indonesia" },
  { code: "485", name: "Bank MNC" },
  { code: "490", name: "Bank Neo Commerce" },
  { code: "501", name: "Bank Digital BCA" },
  { code: "503", name: "Bank National Nobu" },
  { code: "506", name: "Bank Mega Syariah" },
  { code: "513", name: "Bank Ina Perdana" },
  { code: "517", name: "Panin Dubai Syariah" },
  { code: "521", name: "Bank KB Syariah Bukopin" },
  { code: "523", name: "Bank Sahabat Sampoerna" },
  { code: "535", name: "SeaBank" },
  { code: "536", name: "Bank BCA Syariah" },
  { code: "542", name: "Bank Jago" },
  { code: "547", name: "Bank BTPN Syariah" },
  { code: "553", name: "Bank Mayora" },
  { code: "555", name: "Bank Index Selindo" },
  { code: "567", name: "Allo Bank" },
  { code: "947", name: "Bank Aladin Syariah" },
] as const;

export function getBankName(code: string) {
  return BANKS.find((bank) => bank.code === code)?.name ?? "Bank lainnya";
}

/* ---- Pintasan "inisial": ketik sebagian nama/alias -> dropdown otomatis memilih penyedia ---- */
const EWALLET_ALIASES: Record<string, string[]> = {
  GOPAY: ["gopay", "gp", "go"],
  DANA: ["dana", "da"],
  OVO: ["ovo"],
  ShopeePay: ["shopeepay", "shopee", "spay", "sp"],
  LinkAja: ["linkaja", "link", "la"],
};

const BANK_ALIASES: Record<string, string[]> = {
  "002": ["bri"], "008": ["mandiri", "mdr"], "009": ["bni"], "014": ["bca"], "451": ["bsi", "syariahindonesia"],
  "022": ["cimb", "niaga"], "013": ["permata"], "011": ["danamon"], "200": ["btn"], "535": ["seabank", "sea"],
  "542": ["jago"], "501": ["bcadigital", "digitalbca", "blu"], "426": ["mega"], "490": ["neo", "neocommerce"],
  "147": ["muamalat"], "567": ["allo"], "016": ["maybank"], "019": ["panin"], "023": ["uob"], "028": ["ocbc", "nisp"],
  "046": ["dbs"], "213": ["smbc", "btpn"], "110": ["bjb"], "111": ["dki", "jakarta"], "114": ["jatim"], "113": ["jateng"],
  "441": ["bukopin", "kbbukopin"], "484": ["hana"], "485": ["mnc"], "506": ["megasyariah"], "536": ["bcasyariah"],
};

/** Mengembalikan kode dropdown (nama e-wallet / kode bank 3 digit) yang paling cocok, atau null. */
export function matchProvider(type: "bank" | "ewallet", query: string): string | null {
  const q = query.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (!q) return null;
  const entries: { code: string; keys: string[]; label: string }[] = type === "ewallet"
    ? EWALLETS.map((name) => ({ code: name, keys: [name.toLowerCase(), ...(EWALLET_ALIASES[name] ?? [])], label: name.toLowerCase() }))
    : BANKS.map((bank) => ({
        code: bank.code,
        keys: [...(BANK_ALIASES[bank.code] ?? []), bank.name.toLowerCase().replace(/^bank\s+/, "").replace(/[^a-z0-9]/g, "")],
        label: bank.name.toLowerCase().replace(/[^a-z0-9]/g, ""),
      }));
  const tiers: ((e: typeof entries[number]) => boolean)[] = [
    (e) => e.keys.includes(q),                                   // alias persis
    (e) => e.keys.some((k) => k.startsWith(q)),                  // awalan alias / nama (mis. "gop" -> gopay)
    (e) => e.label.includes(q),                                   // mengandung
  ];
  for (const test of tiers) {
    const hit = entries.find(test);
    if (hit) return hit.code;
  }
  return null;
}
