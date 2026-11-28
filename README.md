# Validasi Rekening — Bank & E-Wallet

Aplikasi Next.js untuk validasi nama pemilik rekening bank & e-wallet: akun pengguna, API key per akun, saldo & ledger, top-up manual, dokumentasi API, dan panel admin.

## Deploy cepat (3 langkah)

1. **GitHub** — extract ZIP ini, lalu upload semua isinya ke repository GitHub baru (drag & drop file/folder di halaman repo → *Commit changes*). Jangan upload folder `node_modules`.
2. **Vercel** — *Add New → Project* → pilih repo tadi → **Deploy** (framework Next.js terdeteksi otomatis). Sebelum menekan Deploy, buka **Environment Variables** dan isi:

   | Nama | Isi |
   |---|---|
   | `ADMIN_USERNAME` | username admin, mis. `admin` (boleh juga email) |
   | `ADMIN_PASSWORD` | password admin (min. 8 karakter) |

3. **Database** — setelah project dibuat: tab **Storage → Create → Neon (Postgres) → Connect to Project**, lalu **Redeploy**. `DATABASE_URL` terisi otomatis. (Atau isi `DATABASE_URL` sendiri bila punya Postgres lain.)

Selesai. Buka domain Vercel Anda dan login memakai `ADMIN_USERNAME` + `ADMIN_PASSWORD`. Tabel database dibuat otomatis pada request pertama.

- Ganti password: menu **Profil & keamanan** (klik avatar / nama di sidebar). Jika lupa password admin: di Vercel isi `ADMIN_PASSWORD` baru + `ADMIN_FORCE_RESET=true` → Redeploy → login → hapus `ADMIN_FORCE_RESET`.
- Biaya per cek (e-wallet & bank) serta minimum top-up diatur di **Kontrol admin → Biaya per cek** (tanpa redeploy).
- `AUTH_SECRET` tidak wajib (dibuat otomatis dari `DATABASE_URL`).
- Variabel opsional lain: lihat `.env.example`.

## Lokal

```bash
cp .env.example .env.local   # isi DATABASE_URL, ADMIN_USERNAME, ADMIN_PASSWORD
pnpm install && pnpm dev
```

## API

```bash
curl -G 'https://DOMAIN-ANDA/api/v1/validate' \
  -H 'Authorization: Bearer cd_live_API_KEY_ANDA' \
  --data-urlencode 'type=ewallet' --data-urlencode 'code=DANA' \
  --data-urlencode 'account_number=081234567890' \
  --data-urlencode 'initial=da'
```

`type` = `ewallet` | `bank`; `code` = kode provider/bank (mis. `535` SeaBank); `account_number` = nomor akun; `initial` (opsional) = huruf awal nama pemilik. API key juga bisa lewat header `x-api-key`. Riwayat menyimpan nomor yang sudah dimasking. Domain pada halaman Dokumentasi API diambil otomatis dari domain yang sedang dibuka.

Respons: `valid` (true/false), `status` (`valid`/`invalid`), `name`, `message`, `account_type`, `initial_match`, `billed`, `balance`, `unlimited`, `data` (respons mentah provider). Daftar lengkap field & kode error ada di halaman **Dokumentasi API**.

### Aturan biaya
- Hasil **valid maupun tidak valid** (konklusif) ditagih sesuai tarif e-wallet/bank.
- Provider error / tidak terjangkau / respons tak dikenali → **tidak ditagih**.
- **Paket Unlimited aktif → Rp0** untuk valid maupun tidak valid.

## Admin

Admin dapat: melihat anggota; **mengisi/mengurangi saldo tanpa batas nominal** praktis (batas teknis 1 kuadriliun per operasi); **reset password member** (kosongkan = dibuatkan otomatis, sesi lama member langsung tidak berlaku); **hapus akun member** (beserta seluruh riwayatnya, akun admin tidak bisa dihapus lewat panel); menangguhkan/mengaktifkan akun; menyetujui/menolak top-up; **mengatur paket Unlimited** (harga saldo & masa aktif hari) serta memberi/mencabut unlimited per member; dan menjalankan **Tes koneksi provider** (diagnosis URL e-wallet/bank tanpa memotong saldo). Semua perubahan saldo tercatat di ledger.

## Tab Cek rekening & Hit Log
Halaman **Cek rekening**: form di kiri, **Hasil Pengecekan** di kolom kanan (placeholder sebelum ada hasil), dan blok "Hasil yang jelas, sebelum transaksi" di bagian bawah. **Hit Log** kini menjadi tab sendiri di sidebar, tepat di bawah *Cek rekening*.

## Tampilan responsif
Tata letak menyesuaikan lebar & tinggi jendela: sidebar menjadi menu geser di lebar ≤900px, grid jadi 1 kolom di layar kecil, tabel panjang bisa digeser dalam kotaknya, Hit Log & rekap hit user berubah jadi kartu di ≤700px, sidebar bisa di-scroll saat jendela pendek. Tidak ada scroll horizontal halaman dari 320px sampai layar lebar.

## Hit Log & Dashboard Hit
Member: **Cek rekening → Hit Log** (bagian bawah): waktu, produk, endpoint (API key / Website), detail rekening, status HTTP, latency, biaya; 10 hit per halaman. Admin: **Kontrol admin → Dashboard hit** (hit hari ini / 7 hari / bulan ini, grafik 14 hari, rekap per user, klik *Lihat log* untuk riwayat user tersebut). Hari & bulan dihitung WIB. Kolom log baru (`result_name`, `latency_ms`, `http_status`, `via`) ditambahkan otomatis (migrasi idempoten); hit lama tampil dengan nama/latency `—`. Hit gagal (saldo kurang / provider error, tidak memotong saldo) ikut tercatat.

## Maintenance API key
Admin: **Kontrol admin → Maintenance API key**. Saklar on/off, cakupan (hanya API key, atau API key + website), pesan kustom, dan durasi otomatis selesai (menit, opsional). Saat aktif, request non-admin ditolak `503` + `code: API_MAINTENANCE` + header `Retry-After` **sebelum** provider dipanggil (saldo tidak terpotong). Admin dikecualikan untuk pengujian. Disimpan di tabel `app_settings` (tanpa migrasi, tanpa redeploy).

## Paket Unlimited
Member menukar saldo di halaman **Top up saldo → Paket Unlimited**. Selama aktif, pengecekan valid maupun tidak valid tidak memotong saldo. Membeli saat masih aktif memperpanjang masa aktif. Harga & masa aktif diatur admin di **Kontrol admin → Biaya per cek & paket Unlimited**.

## Jika cek bank gagal ("tidak dapat dihubungi")
Buka **Kontrol admin → Tes koneksi provider**. Tabel hasil menunjukkan URL mana yang terjangkau (HTTP status + cuplikan respons) atau kode error jaringan (`TIMEOUT`, `ECONNREFUSED`, `ERR_SSL_WRONG_VERSION_NUMBER`, ...). Provider e-wallet dipanggil dengan `api_key` (default bawaan; override lewat env `EWALLET_API_KEY`). Atur `BANK_API_BASE` sesuai hasilnya. Log server (`[validate] ...`) juga mencatat penyebabnya.

## Tes
`npm test` (Node 22.6+) menjalankan tes normalisasi respons provider, fallback http/https, inisial, dan keputusan penagihan. Daftar kode bank di `lib/banks.ts`; konfirmasi ulang sebelum dipakai produksi. Database dimigrasi otomatis (kolom `unlimited_until`, `pw_changed_at`, `result_status`) saat request pertama setelah update.
