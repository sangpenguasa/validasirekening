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

`type` = `ewallet` | `bank`; `code` = kode provider/bank (mis. `535` SeaBank); `account_number` = nomor akun. API key juga bisa lewat header `x-api-key`. Saldo dipotong hanya jika provider sukses; riwayat menyimpan nomor yang sudah dimasking. Domain pada halaman Dokumentasi API diambil otomatis dari domain yang sedang dibuka.

## Admin

Admin dapat melihat anggota, menyesuaikan saldo, menangguhkan/mengaktifkan akun, serta menyetujui/menolak top-up. Semua perubahan saldo tercatat di ledger. Daftar kode bank di `lib/banks.ts`; konfirmasi ulang sebelum dipakai produksi.
