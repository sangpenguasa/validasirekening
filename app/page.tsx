'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity, ArrowDownLeft, ArrowRight, ArrowUpRight, BadgeCheck, Banknote, BookOpen,
  Check, CheckCircle2, ChevronDown, CircleHelp, Clipboard, Code2, CreditCard, FileClock,
  Fingerprint, Gauge, KeyRound, Landmark, LayoutDashboard, LoaderCircle, LogOut, Menu,
  Plus, RefreshCw, Search, Shield, ShieldAlert, Sparkles, UserRound, Users, Wallet,
  Wrench, X, Zap,
} from "lucide-react";
import { BANKS, EWALLETS, matchProvider } from "@/lib/banks";

type User = {
  id: string; name: string; email: string; role: "user" | "admin";
  status: "active" | "suspended"; balance: number; apiKeyPrefix: string; createdAt?: string;
  unlimitedActive?: boolean; unlimitedUntil?: string | null;
};
type CheckItem = { id: string; check_type: string; code: string; provider_name: string; account_number_masked: string; charged_amount: string; result_status?: string | null; created_at: string };
type LedgerItem = { id: string; delta: string; balance_after: string; kind: string; note: string; created_at: string };
type Topup = { id: string; amount: string; note: string | null; status: string; created_at: string; user_name?: string; user_email?: string };
type MaintenanceInfo = { active: boolean; scope: "api" | "all"; message: string; until: string | null };
type Dashboard = { user: User; maintenance?: MaintenanceInfo; pricePerCheck: number; prices?: { ewallet: number; bank: number }; minimumTopup: number; unlimited?: { price: number; days: number }; checks: CheckItem[]; ledger: LedgerItem[]; topups: Topup[]; checksThisMonth: number };
type PageKey = "overview" | "validate" | "hits" | "topup" | "docs" | "admin" | "profile";

const money = (value: number | string) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(Number(value) || 0);
const dateLabel = (value: string) => new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
const priceLabel = (prices?: { ewallet: number; bank: number }, fallback = 100) => !prices ? money(fallback) : prices.ewallet === prices.bank ? money(prices.ewallet) : `${money(prices.ewallet)} / ${money(prices.bank)}`;
const chargeLabel = (amount: number | string) => Number(amount) === 0 ? "Rp0 (Unlimited)" : `−${money(amount)}`;
const resultLabel = (status?: string | null) => status === "invalid" ? "Tidak valid" : status === "valid" ? "Valid" : status === "error" ? "Gagal" : "Selesai";
const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, headers: { "content-type": "application/json", ...(init?.headers ?? {}) }, cache: "no-store" });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error ? (data.detail ? `${data.error} [${data.detail}]` : data.error) : "Permintaan tidak berhasil.");
  return data as T;
}

function Brand({ compact = false }: { compact?: boolean }) {
  return <div className={`brand ${compact ? "brand-compact" : ""}`}><span className="brand-mark"><Check size={19} strokeWidth={3.2} /></span><span className="brand-word">Validasi <span>rekening</span><small>BANK &amp; E-WALLET</small></span></div>;
}

function AuthScreen({ onAuthenticated }: { onAuthenticated: (user: User, apiKey?: string) => void }) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showDocs, setShowDocs] = useState(false);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const data = await requestJson<{ user: User; apiKey?: string }>(`/api/auth/${mode}`, { method: "POST", body: JSON.stringify({ name, email, password }) });
      onAuthenticated(data.user, data.apiKey);
    } catch (err) { setError(err instanceof Error ? err.message : "Tidak dapat masuk."); }
    finally { setBusy(false); }
  }
  return <main className="auth-shell">
    <section className="auth-story">
      <div className="auth-top"><Brand /></div>
      <div className="story-copy"><div className="eyebrow"><span className="pulse-dot" /> REKENING VALID. DATA TERJAGA.</div>
        <h1>Validasi <em>rekening</em><br />bank &amp; e‑wallet</h1>
        <p>Validasi rekening bank dan e-wallet lewat satu API yang ringan, transparan, dan siap dipakai.</p>
        <div className="story-metric"><div><b>01</b><span>API key per akun</span></div><div><b>02</b><span>Saldo real-time</span></div><div><b>03</b><span>Audit tiap cek</span></div></div>
      </div>
      <div className="auth-footer"><span>© 2026 Validasi Rekening</span><span className="secure-note"><Shield size={14} /> Data sensitif diproses di server</span></div>
      <div className="auth-orbit orbit-one" /><div className="auth-orbit orbit-two" />
    </section>
    <section className="auth-panel"><div className="auth-card">
      <div className="auth-card-top"><span className="tiny-label">PORTAL PENGGUNA</span><span className="online-badge"><span /> SERVICE ONLINE</span></div>
      <h2>{mode === "login" ? "Masuk ke akun" : "Buat akun baru"}</h2>
      <p className="auth-sub">{mode === "login" ? "Lanjutkan ke workspace validasi rekening Anda." : "Satu akun. Satu API key. Siap dipakai."}</p>
      {error && <div className="inline-error"><ShieldAlert size={16} />{error}</div>}
      <form onSubmit={submit} className="auth-form">
        {mode === "register" && <label>Nama lengkap<div className="input-wrap"><UserRound size={17} /><input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nama Anda" autoComplete="name" required minLength={2} maxLength={80} /></div></label>}
        <label>{mode === "login" ? "Email / Username" : "Email"}<div className="input-wrap"><span className="at-sign">@</span><input value={email} onChange={(e) => setEmail(e.target.value)} type={mode === "login" ? "text" : "email"} placeholder={mode === "login" ? "email atau username" : "nama@email.com"} autoComplete={mode === "login" ? "username" : "email"} autoCapitalize="none" spellCheck={false} required /></div></label>
        <label>Password<div className="input-wrap"><KeyRound size={17} /><input value={password} onChange={(e) => setPassword(e.target.value)} type={showPassword ? "text" : "password"} placeholder={mode === "register" ? "Minimal 10 karakter" : "Masukkan password"} autoComplete={mode === "register" ? "new-password" : "current-password"} required minLength={mode === "register" ? 10 : 1} /><button className="input-action" type="button" onClick={() => setShowPassword(!showPassword)}>{showPassword ? "Sembunyikan" : "Lihat"}</button></div></label>
        <button className="btn btn-primary btn-wide" disabled={busy}>{busy ? <LoaderCircle className="spin" size={18} /> : <>{mode === "login" ? "Masuk ke dashboard" : "Daftar & buat API key"}<ArrowRight size={17} /></>}</button>
      </form>
      <div className="auth-switch">{mode === "login" ? "Belum punya akun?" : "Sudah punya akun?"}<button onClick={() => { setMode(mode === "login" ? "register" : "login"); setError(""); }}>{mode === "login" ? "Daftar gratis" : "Masuk"}</button></div>
      <button type="button" className="auth-docs-link" onClick={() => setShowDocs(true)}><BookOpen size={15} /> Lihat dokumentasi API</button>
      <div className="auth-divider"><span>TERHUBUNG DENGAN</span></div>
      <div className="auth-services"><span><Landmark size={15} /> BANK</span><span><Wallet size={15} /> E-WALLET</span><span><ShieldCheckIcon /> SECURE API</span></div>
    </div><div className="auth-legal">Dengan melanjutkan, Anda menyetujui ketentuan layanan dan kebijakan privasi Validasi Rekening.</div></section>
    {showDocs && <PublicDocsModal onClose={() => setShowDocs(false)} />}
  </main>;
}

function PublicDocsModal({ onClose }: { onClose: () => void }) {
  const [tab, setTab] = useState<"curl" | "javascript">("curl");
  const [copied, setCopied] = useState(false);
  const base = typeof window !== "undefined" ? window.location.origin : "";
  const curl = `curl -G '${base}/api/v1/validate' \\\n  -H 'Authorization: Bearer cd_live_API_KEY_ANDA' \\\n  --data-urlencode 'type=ewallet' \\\n  --data-urlencode 'code=DANA' \\\n  --data-urlencode 'account_number=081234567890'`;
  const js = `const url = new URL("${base}/api/v1/validate");\nurl.search = new URLSearchParams({\n  type: "bank",\n  code: "002", // BRI\n  account_number: "123456789012",\n});\n\nconst res = await fetch(url, {\n  headers: { Authorization: "Bearer cd_live_API_KEY_ANDA" },\n});\nconst result = await res.json();\nif (result.valid) console.log(result.name);`;
  const valid = { success: true, valid: true, status: "valid", name: "NAMA PEMILIK", message: "ok", account_type: "wallet_account", billed: 100, balance: 9900, unlimited: false, type: "ewallet", code: "DANA", provider: "DANA" };
  const invalid = { success: true, valid: false, status: "invalid", name: null, message: "Account bank tidak valid", account_type: "bank_account", billed: 100, balance: 9800, unlimited: false, type: "bank", code: "002" };
  const copy = async () => { await navigator.clipboard.writeText(tab === "curl" ? curl : js); setCopied(true); window.setTimeout(() => setCopied(false), 1500); };
  const errors: [string, string, string][] = [
    ["400", "INVALID_TYPE · INVALID_ACCOUNT_NUMBER · INVALID_BANK_CODE · INVALID_EWALLET_CODE", "Parameter tidak sesuai format"],
    ["401", "UNAUTHORIZED", "API key salah / tidak dikirim"],
    ["402", "INSUFFICIENT_BALANCE", "Saldo kurang dan paket Unlimited tidak aktif"],
    ["503", "API_MAINTENANCE", "API key sedang maintenance (lihat header Retry-After)"],
    ["403", "ACCOUNT_SUSPENDED", "Akun ditangguhkan"],
    ["502", "UPSTREAM_UNAVAILABLE · UPSTREAM_ERROR · UPSTREAM_UNRECOGNIZED", "Provider bermasalah (tidak ditagih)"],
  ];
  return <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={onClose}><div className="modal-card docs-modal" onClick={(e) => e.stopPropagation()}>
    <button className="modal-x" onClick={onClose} aria-label="Tutup"><X size={18} /></button>
    <div className="eyebrow">DEVELOPER CENTER</div><h2>Dokumentasi API</h2>
    <p className="docs-lead">Satu endpoint untuk validasi nama pemilik rekening bank dan e-wallet. Daftar akun untuk mendapatkan API key.</p>
    <div className="endpoint-head"><span className="method-get">GET</span><code>{base}/api/v1/validate</code></div>
    <p className="docs-note">Autentikasi: header <code>Authorization: Bearer API_KEY</code> atau <code>x-api-key</code>. Mendukung juga <code>POST</code> dengan body JSON.</p>
    <h4>Parameter</h4>
    <div className="table-scroll"><table><thead><tr><th>PARAMETER</th><th>WAJIB</th><th>KETERANGAN</th></tr></thead><tbody>
      <tr><td><code>type</code></td><td>Ya</td><td><code>ewallet</code> atau <code>bank</code></td></tr>
      <tr><td><code>code</code></td><td>Ya</td><td>E-wallet: <code>GOPAY</code>, <code>DANA</code>, <code>OVO</code>, <code>ShopeePay</code>, <code>LinkAja</code>. Bank: kode 3 digit (mis. <code>002</code> BRI, <code>014</code> BCA, <code>008</code> Mandiri, <code>009</code> BNI, <code>535</code> SeaBank)</td></tr>
      <tr><td><code>account_number</code></td><td>Ya</td><td>Nomor rekening / nomor ponsel e-wallet</td></tr>
    </tbody></table></div>
    <div className="panel-heading docs-tabs"><h4>Contoh request</h4><div className="code-tabs"><button className={tab === "curl" ? "active" : ""} onClick={() => setTab("curl")}>cURL</button><button className={tab === "javascript" ? "active" : ""} onClick={() => setTab("javascript")}>JavaScript</button></div></div>
    <div className="code-block"><div className="code-block-top"><span><i /> LIVE EXAMPLE</span><button onClick={copy}>{copied ? <Check size={14} /> : <Clipboard size={14} />} Salin kode</button></div><pre>{tab === "curl" ? curl : js}</pre></div>
    <h4>Response: akun valid</h4><pre className="docs-pre">{JSON.stringify(valid, null, 2)}</pre>
    <h4>Response: akun tidak valid</h4><pre className="docs-pre">{JSON.stringify(invalid, null, 2)}</pre>
    <p className="docs-note"><code>valid</code> bernilai <code>true</code>/<code>false</code>; <code>name</code> bisa tersamar (mis. <code>STEXXX</code>); <code>data</code> berisi respons mentah provider; <code>billed</code> = biaya request ini (0 bila Unlimited aktif).</p>
    <h4>Kode error</h4>
    <div className="table-scroll"><table><thead><tr><th>HTTP</th><th>CODE</th><th>KETERANGAN</th></tr></thead><tbody>{errors.map(([h, c, t]) => <tr key={c}><td>{h}</td><td><code>{c}</code></td><td>{t}</td></tr>)}</tbody></table></div>
    <p className="docs-note">Format error: <code>{`{ "error": "pesan", "code": "KODE" }`}</code></p>
    <h4>Aturan biaya</h4>
    <ul className="docs-list"><li>Hasil valid <b>maupun</b> tidak valid ditagih sesuai tarif.</li><li>Provider error / tidak terjangkau tidak ditagih.</li><li>Paket Unlimited aktif: Rp0 untuk valid maupun tidak valid.</li></ul>
    <button className="btn btn-primary btn-wide" onClick={onClose}>Tutup <ArrowRight size={16} /></button>
  </div></div>;
}

function ShieldCheckIcon() { return <BadgeCheck size={15} />; }

function KeyModal({ apiKey, onClose }: { apiKey: string; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => { await navigator.clipboard.writeText(apiKey); setCopied(true); window.setTimeout(() => setCopied(false), 1800); };
  return <div className="modal-backdrop" role="dialog" aria-modal="true"><div className="modal-card key-modal"><button className="modal-x" onClick={onClose} aria-label="Tutup"><X size={18} /></button><div className="modal-icon"><KeyRound size={23} /></div><div className="eyebrow">KUNCI AKUN BARU</div><h2>Simpan API key Anda</h2><p>Kunci ini hanya ditampilkan sekali. Simpan di tempat aman dan jangan bagikan ke publik.</p><div className="key-display"><code>{apiKey}</code><button onClick={copy}>{copied ? <Check size={16} /> : <Clipboard size={16} />}{copied ? "Tersalin" : "Salin"}</button></div><div className="notice"><Shield size={15} /> Server hanya menyimpan hash API key, bukan nilai aslinya.</div><button className="btn btn-primary btn-wide" onClick={onClose}>Saya sudah menyimpannya <ArrowRight size={16} /></button></div></div>;
}

function AppShell({ user, data, onRefresh, onLogout, onKeyCreated }: { user: User; data: Dashboard | null; onRefresh: () => Promise<void>; onLogout: () => void; onKeyCreated: (key: string) => void }) {
  const [page, setPage] = useState<PageKey>("overview");
  const [mobileNav, setMobileNav] = useState(false);
  const [toast, setToast] = useState("");
  const [loading, setLoading] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const displayUser = data?.user ?? user;
  const notify = useCallback((message: string) => { setToast(message); window.setTimeout(() => setToast(""), 3200); }, []);
  useEffect(() => {
    const handler = (event: Event) => {
      const nextPage = (event as CustomEvent<PageKey>).detail;
      if (["overview", "validate", "hits", "topup", "docs", "admin", "profile"].includes(nextPage)) setPage(nextPage);
    };
    window.addEventListener("navigate", handler);
    return () => window.removeEventListener("navigate", handler);
  }, []);
  const title: Record<PageKey, string> = { overview: "Ringkasan", validate: "Validasi rekening", hits: "Hit Log", topup: "Top up saldo", docs: "Dokumentasi API", admin: "Kontrol admin", profile: "Profil & keamanan" };
  const navItems: { id: PageKey; label: string; icon: typeof LayoutDashboard; group?: string }[] = [
    { id: "overview", label: "Ringkasan", icon: LayoutDashboard, group: "WORKSPACE" },
    { id: "validate", label: "Cek rekening", icon: Search },
    { id: "hits", label: "Hit Log", icon: FileClock },
    { id: "topup", label: "Top up saldo", icon: CreditCard, group: "AKUN" },
    { id: "docs", label: "Dokumentasi API", icon: BookOpen },
    ...(displayUser.role === "admin" ? [{ id: "admin" as const, label: "Kontrol admin", icon: Users, group: "ADMINISTRASI" }] : []),
  ];
  async function reload() { setLoading(true); try { await onRefresh(); } finally { setLoading(false); } }
  return <div className="app-shell">
    <aside className={`sidebar ${mobileNav ? "sidebar-open" : ""}`}>
      <div className="sidebar-brand"><Brand /><button className="mobile-close" onClick={() => setMobileNav(false)}><X size={18} /></button></div>
      <button className="workspace-switch" onClick={() => { setPage("profile"); setMobileNav(false); }} title="Profil & keamanan"><span className="workspace-avatar">{initials(displayUser.name)}</span><span><b>Personal workspace</b><small>{displayUser.role === "admin" ? "ADMINISTRATOR" : "MEMBER"}</small></span><ChevronDown size={15} /></button>
      <nav className="main-nav">{navItems.map((item) => <div key={item.id}>{item.group && <div className="nav-group-label">{item.group}</div>}<button className={`nav-item ${page === item.id ? "active" : ""}`} onClick={() => { setPage(item.id); setMobileNav(false); }}><item.icon size={17} strokeWidth={1.8} /><span>{item.label}</span>{item.id === "admin" && <span className="nav-admin-dot" />}</button></div>)}</nav>
      <div className="sidebar-bottom"><div className="balance-rail"><div className="balance-rail-top"><span>Saldo tersedia</span><Wallet size={15} /></div><b>{money(displayUser.balance)}</b>{displayUser.unlimitedActive && <span className="unl-badge"><Zap size={11} fill="currentColor" /> Unlimited aktif</span>}<button onClick={() => setPage("topup")}>Tambah saldo <Plus size={14} /></button></div><button className="help-link" onClick={() => setPage("docs")}><CircleHelp size={16} /> Butuh bantuan?</button><div className="user-rail"><button className="user-rail-link" onClick={() => { setPage("profile"); setMobileNav(false); }} title="Profil & keamanan"><div className="avatar">{initials(displayUser.name)}</div><span className="user-rail-name"><b>{displayUser.name}</b><small>{displayUser.email}</small></span></button><button className="logout-button" title="Keluar" onClick={onLogout}><LogOut size={16} /></button></div></div>
    </aside>
    {mobileNav && <button className="mobile-scrim" onClick={() => setMobileNav(false)} aria-label="Tutup navigasi" />}
    <main className="main-area"><header className="topbar"><div className="topbar-left"><button className="mobile-menu" onClick={() => setMobileNav(true)}><Menu size={19} /></button><span className="crumb-root">Workspace</span><span className="crumb-slash">/</span><b>{title[page]}</b></div><div className="topbar-right"><div className="system-status"><span /> Semua sistem normal</div><button className="icon-button" title="Muat ulang" onClick={reload}><RefreshCw size={16} className={loading ? "spin" : ""} /></button><button className="topbar-balance" onClick={() => setPage("topup")}><Wallet size={15} /><span>{money(displayUser.balance)}</span><Plus size={14} /></button><div className="user-menu-wrap"><button className="avatar top-avatar avatar-btn" onClick={() => setMenuOpen((v) => !v)} aria-haspopup="menu" aria-expanded={menuOpen} title="Akun">{initials(displayUser.name)}</button>{menuOpen && <><button className="menu-scrim" aria-label="Tutup menu" onClick={() => setMenuOpen(false)} /><div className="user-menu" role="menu"><div className="user-menu-head"><b>{displayUser.name}</b><small>{displayUser.email}</small></div><button role="menuitem" onClick={() => { setPage("profile"); setMenuOpen(false); }}><UserRound size={15} /> Profil & keamanan</button><button role="menuitem" onClick={() => { setPage("topup"); setMenuOpen(false); }}><Wallet size={15} /> Top up saldo</button><button role="menuitem" onClick={() => { setPage("docs"); setMenuOpen(false); }}><KeyRound size={15} /> API key</button><button role="menuitem" className="menu-danger" onClick={() => { setMenuOpen(false); onLogout(); }}><LogOut size={15} /> Keluar</button></div></>}</div></div></header>
      <div className="content-area"><MaintenanceBanner info={data?.maintenance} isAdmin={displayUser.role === "admin"} />{page === "overview" && <OverviewPage user={displayUser} data={data} onNavigate={setPage} />}{page === "validate" && <ValidatePage user={displayUser} data={data} onSuccess={async (msg) => { notify(msg); await onRefresh(); }} />}{page === "hits" && <HitsPage />}{page === "topup" && <TopupPage data={data} user={displayUser} onRefresh={onRefresh} notify={notify} />}{page === "docs" && <DocsPage user={displayUser} pricePerCheck={data?.pricePerCheck ?? 100} prices={data?.prices} onKeyCreated={onKeyCreated} notify={notify} />}{page === "admin" && displayUser.role === "admin" && <AdminPage notify={notify} onRefresh={onRefresh} />}{page === "profile" && <ProfilePage user={displayUser} data={data} onRefresh={onRefresh} onKeyCreated={onKeyCreated} onNavigate={setPage} notify={notify} />}</div>
    </main>
    {toast && <div className="toast"><CheckCircle2 size={17} />{toast}</div>}
  </div>;
}

function OverviewPage({ user, data, onNavigate }: { user: User; data: Dashboard | null; onNavigate: (page: PageKey) => void }) {
  const checks = data?.checks ?? [];
  const totalChecks = data?.checksThisMonth ?? 0;
  const totalSpend = checks.reduce((sum, item) => sum + Number(item.charged_amount), 0);
  return <div className="page-stack">
    <section className="welcome-row"><div><div className="eyebrow">{new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date()).toUpperCase()}</div><h1>Selamat datang, {user.name.split(" ")[0]}<span className="welcome-period">.</span></h1><p>Semua kebutuhan verifikasi rekening, dalam satu tempat.</p></div><button className="btn btn-primary" onClick={() => onNavigate("validate")}><Zap size={16} fill="currentColor" /> Mulai pengecekan <ArrowRight size={16} /></button></section>
    <section className="hero-card"><div className="hero-copy"><span className="hero-kicker"><span className="pulse-dot" /> API STATUS: OPERATIONAL</span><h2>Validasi sebelum<br />transaksi. <em>Lebih tenang.</em></h2><p>Pastikan nama penerima cocok dengan rekening tujuan sebelum Anda mengirim dana.</p><button className="hero-link" onClick={() => onNavigate("validate")}>Coba validasi rekening <ArrowRight size={15} /></button></div><div className="hero-graphic" aria-hidden="true"><div className="graphic-ring ring-a" /><div className="graphic-ring ring-b" /><div className="graphic-orbit"><span className="orbit-pill"><Landmark size={16} /> BANK</span><span className="orbit-pill"><Wallet size={16} /> WALLET</span></div><div className="verify-tile"><span className="verify-tile-top"><span>ACCOUNT CHECK</span><span className="tiny-live">LIVE</span></span><div className="verify-bars"><i /><i /><i /><i /></div><div className="verify-name"><span className="mini-avatar">A</span><span><b>Account verified</b><small>Identity matched</small></span><BadgeCheck size={20} /></div></div></div><span className="hero-sparkle"><Sparkles size={18} /></span></section>
    <section className="stat-grid"><StatCard label="Saldo akun" value={money(user.balance)} hint="Tersedia untuk pengecekan" icon={Wallet} accent="lime"/><StatCard label="Pengecekan bulan ini" value={String(totalChecks).padStart(2, "0")} hint="Validasi berhasil" icon={Activity}/><StatCard label="Biaya per cek" value={priceLabel(data?.prices, data?.pricePerCheck)} hint="Valid & tidak valid · Rp0 saat Unlimited" icon={ArrowDownLeft}/><StatCard label="Pemakaian terbaru" value={money(totalSpend)} hint="Dari 8 aktivitas terakhir" icon={Gauge}/></section>
    <section className="overview-grid"><div className="panel activity-panel"><div className="panel-heading"><div><span className="eyebrow">JEJAK AKTIVITAS</span><h3>Pengecekan terbaru</h3></div><button className="text-link" onClick={() => onNavigate("validate")}>Cek rekening <ArrowRight size={14} /></button></div>{checks.length ? <div className="activity-list">{checks.slice(0, 5).map((item) => <div className="activity-row" key={item.id}><div className={`activity-icon ${item.check_type}`}><ActivityTypeIcon type={item.check_type} /></div><div className="activity-info"><b>{item.provider_name}</b><span>{item.check_type === "bank" ? "Bank" : "E-wallet"} · {item.account_number_masked}</span></div><div className="activity-meta"><span className={item.result_status === "invalid" ? "status-bad" : "status-good"}><CheckCircle2 size={13} /> {resultLabel(item.result_status)}</span><small>{dateLabel(item.created_at)}</small></div><b className="activity-price">{chargeLabel(item.charged_amount)}</b></div>)}</div> : <EmptyState icon={FileClock} title="Belum ada aktivitas" copy="Validasi rekening pertama Anda akan muncul di sini." action="Mulai pengecekan" onClick={() => onNavigate("validate")} />}</div>
      <div className="panel quick-panel"><div className="panel-heading"><div><span className="eyebrow">AKSES CEPAT</span><h3>Yang Anda perlukan</h3></div><span className="quick-badge"><Sparkles size={13} /> READY</span></div><div className="quick-card" onClick={() => onNavigate("docs")} role="button" tabIndex={0}><div className="quick-card-icon"><Code2 size={19} /></div><div><b>Integrasikan API</b><span>Hubungkan aplikasi Anda dalam beberapa menit.</span></div><ArrowRight size={16} /></div><div className="quick-card" onClick={() => onNavigate("topup")} role="button" tabIndex={0}><div className="quick-card-icon wallet-icon"><CreditCard size={19} /></div><div><b>Isi saldo akun</b><span>Ajukan top-up agar pengecekan tetap berjalan.</span></div><ArrowRight size={16} /></div><div className="balance-tip"><span className="tip-indicator" /><span>Setiap pengecekan (valid maupun tidak valid) dikenakan biaya <b>{priceLabel(data?.prices, data?.pricePerCheck)}</b>, gratis saat paket Unlimited aktif.</span></div></div></section>
    <section className="bottom-strip"><div><span className="bottom-strip-icon"><Shield size={18} /></span><span><b>Transaksi tercatat, data tetap minim.</b><small>Nomor rekening tidak disimpan utuh pada riwayat aktivitas.</small></span></div><button onClick={() => onNavigate("docs")}>Pelajari API <ArrowRight size={14} /></button></section>
  </div>;
}

function ActivityTypeIcon({ type }: { type: string }) { return type === "bank" ? <Landmark size={17} /> : <Wallet size={17} />; }
function StatCard({ label, value, hint, icon: Icon, accent }: { label: string; value: string; hint: string; icon: typeof Wallet; accent?: string }) { return <div className="stat-card"><div className={`stat-icon ${accent === "lime" ? "stat-lime" : ""}`}><Icon size={18} /></div><span className="stat-label">{label}</span><b className="stat-value">{value}</b><span className="stat-hint">{hint}</span></div>; }
function EmptyState({ icon: Icon, title, copy, action, onClick }: { icon: typeof FileClock; title: string; copy: string; action?: string; onClick?: () => void }) { return <div className="empty-state"><span className="empty-icon"><Icon size={20} /></span><b>{title}</b><p>{copy}</p>{action && <button className="text-link" onClick={onClick}>{action} <ArrowRight size={14} /></button>}</div>; }

type CheckResult = {
  verdict: "valid" | "invalid"; name: string | null; message: string | null; accountType: string | null;
  initialMatch: boolean | null; billed: number; unlimited: boolean; balance: number; providerName: string;
  account: string; type: string; code: string; raw: unknown;
};

function ResultCard({ result }: { result: CheckResult }) {
  const [copied, setCopied] = useState(false);
  const [showRaw, setShowRaw] = useState(false);
  const copyName = async () => { if (!result.name) return; await navigator.clipboard.writeText(result.name); setCopied(true); window.setTimeout(() => setCopied(false), 1600); };
  const cost = result.unlimited ? "Rp0 · Unlimited aktif" : money(result.billed);
  return <section className="vr-result">
    <h3 className="vr-title">Hasil Pengecekan</h3>
    {result.verdict === "valid"
      ? <div className="vr-card vr-ok">
          <div className="vr-card-top"><span className="vr-state"><BadgeCheck size={17} /> Akun valid</span><button type="button" className="vr-copy" onClick={copyName}>{copied ? <Check size={13} /> : <Clipboard size={13} />} {copied ? "Tersalin" : "Salin Nama"}</button></div>
          <div className="vr-name">{result.name}</div>
          <div className="vr-chips"><span>{result.providerName}</span><span>{result.account}</span><span>{result.accountType ?? (result.type === "bank" ? "bank_account" : "wallet_account")}</span>{result.initialMatch !== null && <span className={result.initialMatch ? "chip-good" : "chip-warn"}>Inisial {result.initialMatch ? "cocok" : "tidak cocok"}</span>}</div>
        </div>
      : <div className="vr-card vr-bad">
          <div className="vr-card-top"><span className="vr-state vr-state-bad"><ShieldAlert size={18} /> Tidak valid</span></div>
          <p className="vr-reason">{result.message ?? (result.type === "bank" ? "Rekening bank tidak valid" : "E-wallet account tidak valid")}</p>
        </div>}
    <p className="vr-foot">Biaya pengecekan ini: {cost}</p>
    <button type="button" className="vr-raw-toggle" onClick={() => setShowRaw((v) => !v)}>{showRaw ? "Sembunyikan" : "Lihat"} respons mentah provider</button>
    {showRaw && <div className="result-json"><div className="result-json-head"><span>RESPONSE PROVIDER</span><button onClick={() => navigator.clipboard.writeText(JSON.stringify(result.raw, null, 2))}><Clipboard size={14} /> Salin JSON</button></div><pre>{JSON.stringify(result.raw, null, 2)}</pre></div>}
  </section>;
}

function ResultPanel({ result, busy }: { result: CheckResult | null; busy: boolean }) {
  if (result && !busy) return <ResultCard result={result} />;
  return <section className="vr-result"><h3 className="vr-title">Hasil Pengecekan</h3><div className="vr-empty">{busy ? <><LoaderCircle size={22} className="spin" /><b>Menghubungi provider...</b><p>Mohon tunggu, hasil akan tampil di sini.</p></> : <><span className="empty-icon"><Search size={18} /></span><b>Belum ada hasil</b><p>Isi detail rekening di kiri lalu tekan <em>Validasi rekening</em>. Nama pemilik akan tampil di sini.</p></>}</div></section>;
}

function HitsPage() {
  return <div className="page-stack"><PageIntro eyebrow="RIWAYAT REQUEST" title="Hit Log" copy="Semua request validasi dari website dan API key Anda, 10 hit terbaru per halaman." />
    <HitLogPanel endpoint="/api/hits" title="Riwayat hit" copy="Waktu, endpoint, detail rekening, status, latency, dan biaya setiap request." />
  </div>;
}

function ValidatePage({ user, data, onSuccess }: { user: User; data: Dashboard | null; onSuccess: (message: string) => void }) {
  const [type, setType] = useState<"ewallet" | "bank">("ewallet");
  const [code, setCode] = useState<string>(EWALLETS[1]);
  const [accountNumber, setAccountNumber] = useState("");
  const [initial, setInitial] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<CheckResult | null>(null);
  const [error, setError] = useState("");
  const options = type === "ewallet" ? EWALLETS.map((name) => ({ code: name, name })) : BANKS.map((bank) => ({ code: bank.code, name: `${bank.name} · ${bank.code}` }));
  const price = (type === "ewallet" ? data?.prices?.ewallet : data?.prices?.bank) ?? data?.pricePerCheck ?? 100;
  const current = data?.user ?? user;
  const unlimited = Boolean(current.unlimitedActive);
  function changeType(next: "ewallet" | "bank") { setType(next); setCode(next === "ewallet" ? EWALLETS[1] : "535"); setInitial(""); setResult(null); setError(""); }
  function onInitial(value: string) {
    const clean = value.replace(/[^A-Za-z0-9 .]/g, "").slice(0, 20);
    setInitial(clean);
    const hit = matchProvider(type, clean);
    if (hit) setCode(hit);
  }
  const initialHit = initial.trim() ? matchProvider(type, initial) : null;
  const initialLabel = initialHit ? (type === "ewallet" ? initialHit : BANKS.find((b) => b.code === initialHit)?.name ?? initialHit) : "";
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setResult(null);
    const account = accountNumber.trim();
    try {
      const r = await requestJson<{ valid: boolean; status: string; name: string | null; message: string | null; account_type: string | null; initial_match: boolean | null; data: unknown; billed: number; balance: number; unlimited: boolean; type: string; code: string; provider: string }>("/api/v1/validate", { method: "POST", body: JSON.stringify({ type, code, account_number: account }) });
      setResult({ verdict: r.valid ? "valid" : "invalid", name: r.name, message: r.message, accountType: r.account_type, initialMatch: r.initial_match, billed: r.billed, unlimited: r.unlimited, balance: r.balance, providerName: r.provider, account, type: r.type, code: r.code, raw: r.data });
      setAccountNumber(""); onSuccess(r.valid ? "Akun valid. Saldo sudah diperbarui." : "Akun tidak valid. Saldo sudah diperbarui.");
    } catch (err) { setError(err instanceof Error ? err.message : "Validasi belum berhasil."); }
    finally { setBusy(false); }
  }
  const insufficient = !unlimited && (current.balance ?? 0) < price;
  return <div className="page-stack"><PageIntro eyebrow="VALIDASI REKENING" title="Pastikan penerima, sebelum kirim." copy="Cek nama pemilik rekening bank dan e-wallet langsung dari workspace Anda." />
    <div className="validate-layout"><section className="panel validate-panel"><div className="panel-heading"><div><span className="eyebrow">DETAIL PENGECEKAN</span><h3>Rekening tujuan</h3></div><span className="secure-pill"><Shield size={13} /> AMAN</span></div>
      <div className="segmented"><button type="button" className={type === "ewallet" ? "selected" : ""} onClick={() => changeType("ewallet")}><Wallet size={16} /> E-wallet</button><button type="button" className={type === "bank" ? "selected" : ""} onClick={() => changeType("bank")}><Landmark size={16} /> Bank</button></div>
      <form onSubmit={submit} className="validate-form">
        <label>Pilih {type === "bank" ? "bank" : "e-wallet"}<div className="select-wrap"><select value={code} onChange={(e) => setCode(e.target.value)}>{options.map((option) => <option value={option.code} key={option.code}>{option.name}</option>)}</select><ChevronDown size={16} /></div></label>
        <label>{type === "ewallet" ? "Inisial e-wallet" : "Inisial bank"} <span className="optional">OPSIONAL</span><div className="input-wrap"><input value={initial} onChange={(e) => onInitial(e.target.value)} placeholder={type === "ewallet" ? "contoh: gop → GoPay" : "contoh: bri → Bank BRI"} autoComplete="off" autoCapitalize="none" maxLength={20} /></div><small className="field-hint">{initial.trim() ? (initialHit ? `Dropdown dipilih otomatis: ${initialLabel}` : "Tidak ada yang cocok, pilih manual di dropdown.") : "Ketik sebagian nama untuk memilih dropdown otomatis."}</small></label>
        <label>{type === "ewallet" ? "Nomor e-wallet" : "Nomor rekening"}<div className="input-wrap"><input value={accountNumber} onChange={(e) => setAccountNumber(e.target.value.replace(/[^0-9+ .-]/g, ""))} placeholder={type === "ewallet" ? "081234567890" : "901398905208"} inputMode="numeric" autoComplete="off" required /></div></label>
        <div className="check-summary"><span><span className="summary-dot" /> Biaya pengecekan</span><b>{unlimited ? <>Rp0 <small>Unlimited aktif</small></> : <>{money(price)} <small>/ cek</small></>}</b></div>
        {error && <div className="inline-error"><ShieldAlert size={16} />{error}</div>}
        <button className="btn btn-primary btn-wide validate-submit" disabled={busy || insufficient || !accountNumber.trim()}>{busy ? <><LoaderCircle size={18} className="spin" /> Menghubungi provider...</> : <><Search size={17} /> Validasi rekening <ArrowRight size={16} /></>}</button>
        {insufficient && <p className="form-footnote warning-text">Saldo Anda belum mencukupi. <a onClick={() => window.dispatchEvent(new CustomEvent("open-topup"))}>Ajukan top-up atau beli paket Unlimited.</a></p>}
        <p className="form-footnote"><Shield size={13} /> Nomor rekening diteruskan ke provider untuk validasi dan tidak disimpan utuh.</p>
      </form></section>
      <aside className="panel validate-result"><ResultPanel result={result} busy={busy} /></aside></div>
    <section className="panel validate-aside validate-info"><div className="vi-main"><div className="aside-top"><span className="aside-emblem"><Fingerprint size={24} /></span><span className="tiny-label">VERIFIKASI REAL-TIME</span></div><h3>Hasil yang jelas,<br />sebelum transaksi.</h3><p>Data pengecekan dikirim langsung ke layanan validasi. Hasil valid maupun tidak valid dikenakan biaya, kecuali Unlimited aktif. Jika provider gagal merespons, saldo tidak terpotong.</p></div><div className="vi-side"><div className="aside-feature"><CheckCircle2 size={16} /><span>Hasil provider ditampilkan langsung</span></div><div className="aside-feature"><CheckCircle2 size={16} /><span>Riwayat menggunakan nomor termasking</span></div><div className="aside-feature"><CheckCircle2 size={16} /><span>Saldo diperbarui secara atomik</span></div><div className="aside-limits"><span>AKUN</span><b>{user.apiKeyPrefix}••••••</b></div></div></section>
  </div>;
}

type HitRow = { id: string; created_at: string; check_type: "bank" | "ewallet"; code: string; provider_name: string; account_number_masked: string; charged_amount: string; result_status: string | null; result_name: string | null; latency_ms: number | null; http_status: number | null; via: "api" | "web" | null };
type HitPage = { hits: HitRow[]; page: number; pageSize: number; total: number; totalPages: number };
type HitUser = { id: string; name: string; email: string; role: "user" | "admin"; status: "active" | "suspended"; today: number; week: number; month: number; total: number; valid: number; invalid: number; errors: number; via_api: number; via_web: number; charged: string; last_hit: string | null };
type HitSummary = { totals: { today: number; week: number; month: number; total: number; active_today: number; errors_today: number }; daily: { day: string; hits: number }[]; users: HitUser[] };
const numberId = new Intl.NumberFormat("id-ID");

function HitLogPanel({ endpoint, reloadKey = 0, title = "Hit Log", copy = "Riwayat request Anda, 10 hit terbaru per halaman." }: { endpoint: string; reloadKey?: number; title?: string; copy?: string }) {
  const [page, setPage] = useState(1);
  const [data, setData] = useState<HitPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const seq = useRef(0);
  useEffect(() => { setPage(1); }, [endpoint, reloadKey]);
  const load = useCallback(async () => {
    const mine = ++seq.current;
    setLoading(true); setError("");
    try {
      const result = await requestJson<HitPage>(`${endpoint}${endpoint.includes("?") ? "&" : "?"}page=${page}`);
      if (mine === seq.current) setData(result);
    } catch (e) { if (mine === seq.current) setError(e instanceof Error ? e.message : "Hit log belum dapat dimuat."); }
    finally { if (mine === seq.current) setLoading(false); }
  }, [endpoint, page, reloadKey]);
  useEffect(() => { void load(); }, [load]);
  const hits = data?.hits ?? [];
  const detail = (h: HitRow) => {
    if (h.result_status === "valid") return <b>{h.result_name || "Nama tidak tersedia"}</b>;
    if (h.result_status === "invalid") return <b>— <em className="hit-bad">tidak valid</em></b>;
    if (h.result_status === "error") return <b><em className="hit-bad">gagal diproses</em></b>;
    return <b>{h.result_name || "—"}</b>;
  };
  return <section className="panel hit-panel">
    <div className="panel-heading"><div><span className="eyebrow">RIWAYAT REQUEST</span><h3>{title}</h3><p className="hit-copy">{copy}</p></div><button className="icon-button" onClick={() => void load()} aria-label="Muat ulang hit log"><RefreshCw size={15} className={loading ? "spin" : ""} /></button></div>
    {error && <div className="inline-error"><ShieldAlert size={16} />{error}</div>}
    <div className="table-scroll"><table className="hit-table"><thead><tr><th>WAKTU</th><th>PRODUK</th><th>ENDPOINT</th><th>DETAIL REKENING</th><th>STATUS</th><th>LATENCY</th><th>BIAYA</th></tr></thead><tbody>
      {hits.map((h) => { const http = h.http_status ?? 200; return <tr key={h.id}>
        <td className="hit-time" data-label="Waktu">{dateLabel(h.created_at)}</td>
        <td data-label="Produk"><b className="hit-product">{h.check_type === "bank" ? "Validasi Rekening Bank" : "Validasi E-Wallet"}</b></td>
        <td data-label="Endpoint"><code>/api/v1/validate</code><small className={`hit-via ${h.via ?? ""}`}>{h.via === "api" ? "API key" : h.via === "web" ? "Website" : "—"}</small></td>
        <td className="hit-detail" data-label="Detail rekening">{detail(h)}<small>{h.provider_name} · {h.account_number_masked}</small></td>
        <td data-label="Status"><span className={`hit-status ${http >= 400 ? "bad" : ""}`}>{http}</span></td>
        <td className="hit-latency" data-label="Latency">{h.latency_ms == null ? "—" : `${numberId.format(h.latency_ms)}ms`}</td>
        <td data-label="Biaya" className={Number(h.charged_amount) > 0 ? "hit-cost" : "hit-cost zero"}>{money(h.charged_amount)}</td>
      </tr>; })}
      {!loading && !hits.length && !error && <tr><td colSpan={7}><div className="empty-state"><span className="empty-icon"><FileClock size={18} /></span><b>Belum ada hit</b><p>Request validasi Anda akan muncul di sini.</p></div></td></tr>}
    </tbody></table></div>
    {data && data.total > 0 && <div className="hit-pager"><span>{numberId.format(data.total)} hit · halaman {data.page} dari {data.totalPages}</span><div><button className="mini-action" disabled={loading || data.page <= 1} onClick={() => setPage(data.page - 1)}>Sebelumnya</button><button className="mini-action" disabled={loading || data.page >= data.totalPages} onClick={() => setPage(data.page + 1)}>Berikutnya</button></div></div>}
  </section>;
}

function HitDashboard() {
  const [summary, setSummary] = useState<HitSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("");
  const [selected, setSelected] = useState<HitUser | null>(null);
  const load = useCallback(async () => {
    setLoading(true); setError("");
    try { setSummary(await requestJson<HitSummary>("/api/admin/hits")); }
    catch (e) { setError(e instanceof Error ? e.message : "Dashboard hit belum dapat dimuat."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const totals = summary?.totals;
  const maxDay = Math.max(1, ...(summary?.daily ?? []).map((d) => d.hits));
  const users = (summary?.users ?? []).filter((u) => `${u.name} ${u.email}`.toLowerCase().includes(filter.trim().toLowerCase()));
  return <>
    <section className="panel hit-dash">
      <div className="panel-heading"><div><span className="eyebrow">DASHBOARD HIT</span><h3>Aktivitas hit per user</h3></div><button className="btn btn-outline" onClick={() => void load()}><RefreshCw size={15} className={loading ? "spin" : ""} /> Muat ulang</button></div>
      {error && <div className="inline-error"><ShieldAlert size={16} />{error}</div>}
      <div className="admin-stats hit-stats">
        <StatCard label="Hit hari ini" value={numberId.format(totals?.today ?? 0)} hint="Zona waktu WIB" icon={Activity} accent="lime" />
        <StatCard label="Hit 7 hari" value={numberId.format(totals?.week ?? 0)} hint="7 hari terakhir" icon={Gauge} />
        <StatCard label="Hit bulan ini" value={numberId.format(totals?.month ?? 0)} hint={`Total ${numberId.format(totals?.total ?? 0)}`} icon={FileClock} />
        <StatCard label="User aktif hari ini" value={numberId.format(totals?.active_today ?? 0)} hint={`${numberId.format(totals?.errors_today ?? 0)} hit gagal hari ini`} icon={Users} />
      </div>
      <div className="hit-chart" aria-label="Grafik hit 14 hari terakhir">{(summary?.daily ?? []).map((d) => <div key={d.day} title={`${d.day}: ${numberId.format(d.hits)} hit`}><span>{d.hits ? numberId.format(d.hits) : ""}</span><i style={{ height: `${Math.max(d.hits ? 6 : 2, Math.round((d.hits / maxDay) * 100))}%` }} /><small>{d.day.slice(8)}/{d.day.slice(5, 7)}</small></div>)}</div>
      <div className="panel-heading hit-user-head"><div><span className="eyebrow">PER USER</span><h3>Rekap hit anggota <span className="member-count">{users.length}</span></h3></div><div className="member-search"><Search size={15} /><input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Cari nama atau email" /></div></div>
      <div className="table-scroll"><table className="hit-table hit-users"><thead><tr><th>USER</th><th>HARI INI</th><th>7 HARI</th><th>BULAN INI</th><th>TOTAL</th><th>VALID / TIDAK / GAGAL</th><th>API / WEB</th><th>BIAYA</th><th>HIT TERAKHIR</th><th /></tr></thead><tbody>
        {users.map((u) => <tr key={u.id} className={selected?.id === u.id ? "hit-row-active" : ""}>
          <td data-label="User"><b>{u.name}</b> {u.role === "admin" && <span className="role-admin">ADMIN</span>}<br /><span className="table-sub">{u.email}{u.status === "suspended" ? " · ditangguhkan" : ""}</span></td>
          <td data-label="Hari ini"><b>{numberId.format(u.today)}</b></td><td data-label="7 hari">{numberId.format(u.week)}</td><td data-label="Bulan ini">{numberId.format(u.month)}</td><td data-label="Total">{numberId.format(u.total)}</td>
          <td className="muted-cell" data-label="Valid / tidak / gagal">{numberId.format(u.valid)} / {numberId.format(u.invalid)} / <span className={u.errors ? "hit-bad" : ""}>{numberId.format(u.errors)}</span></td>
          <td className="muted-cell" data-label="API / web">{numberId.format(u.via_api)} / {numberId.format(u.via_web)}</td>
          <td data-label="Biaya">{money(u.charged)}</td>
          <td className="muted-cell" data-label="Hit terakhir">{u.last_hit ? dateLabel(u.last_hit) : "—"}</td>
          <td><button className="mini-action" onClick={() => setSelected(selected?.id === u.id ? null : u)}>{selected?.id === u.id ? "Tutup" : "Lihat log"}</button></td>
        </tr>)}
        {!loading && !users.length && <tr><td colSpan={10} className="muted-cell">Tidak ada anggota yang cocok.</td></tr>}
      </tbody></table></div>
    </section>
    {selected && <HitLogPanel endpoint={`/api/admin/hits?userId=${selected.id}`} title={`Hit Log — ${selected.name}`} copy={`${selected.email} · 10 hit terbaru per halaman.`} />}
  </>;
}

function PageIntro({ eyebrow, title, copy, action }: { eyebrow: string; title: string; copy: string; action?: React.ReactNode }) { return <section className="page-intro"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p>{copy}</p></div>{action}</section>; }

function TopupPage({ data, user, onRefresh, notify }: { data: Dashboard | null; user: User; onRefresh: () => Promise<void>; notify: (message: string) => void }) {
  const [amount, setAmount] = useState("50000");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [requests, setRequests] = useState<Topup[]>(data?.topups ?? []);
  const minimum = data?.minimumTopup ?? 10000;
  useEffect(() => { setRequests(data?.topups ?? []); }, [data?.topups]);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true);
    try { await requestJson("/api/topups", { method: "POST", body: JSON.stringify({ amount: Number(amount), note }) }); notify("Permintaan top-up dikirim untuk ditinjau admin."); setNote(""); await onRefresh(); }
    catch (err) { notify(err instanceof Error ? err.message : "Pengajuan tidak berhasil."); }
    finally { setBusy(false); }
  }
  return <div className="page-stack"><PageIntro eyebrow="SALDO & TOP UP" title="Jaga saldo tetap siap." copy="Kirim permintaan top-up, lalu admin akan meninjau dan memperbarui saldo akun Anda." action={<div className="balance-big"><span>Saldo tersedia</span><b>{money(user.balance)}</b></div>} />
    <UnlimitedCard data={data} user={user} onRefresh={onRefresh} notify={notify} /><div className="topup-layout"><section className="panel topup-form-panel"><div className="panel-heading"><div><span className="eyebrow">PENGAJUAN MANUAL</span><h3>Ajukan top-up saldo</h3></div><span className="pending-count"><FileClock size={14} /> Ditinjau admin</span></div><form className="topup-form" onSubmit={submit}><label>Nominal top-up<div className="amount-input"><span>Rp</span><input type="number" min={minimum} step="1000" value={amount} onChange={(e) => setAmount(e.target.value)} required /></div></label><div className="amount-presets">{[25000, 50000, 100000, 250000].map((value) => <button type="button" className={Number(amount) === value ? "chosen" : ""} key={value} onClick={() => setAmount(String(value))}>{money(value).replace(",00", "")}</button>)}</div><label>Catatan / referensi transfer <span className="optional">OPSIONAL</span><textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Contoh: transfer BCA pukul 14.25" maxLength={200} rows={3} /></label><div className="topup-note"><Shield size={15} /><span>Permintaan ini belum menambah saldo secara otomatis. Admin akan memeriksa pembayaran dan menyetujui top-up.</span></div><button className="btn btn-primary" disabled={busy || Number(amount) < minimum}>{busy ? <LoaderCircle size={17} className="spin" /> : <><Plus size={17} /> Kirim permintaan</>}</button></form></section>
      <aside className="panel topup-info"><div className="topup-info-icon"><Banknote size={22} /></div><div className="eyebrow">PANDUAN TOP UP</div><h3>Proses yang jelas,<br />saldo tetap terkontrol.</h3><p>Setelah permintaan dibuat, sertakan referensi transfer bila tersedia. Admin akan memverifikasi dan mencatat setiap perubahan saldo.</p><div className="topup-steps"><div><i>01</i><span><b>Ajukan nominal</b><small>Minimum {money(minimum)}.</small></span></div><div><i>02</i><span><b>Tinjau oleh admin</b><small>Periksa status di riwayat pengajuan.</small></span></div><div><i>03</i><span><b>Saldo diperbarui</b><small>Saldo masuk setelah disetujui.</small></span></div></div></aside></div>
    <section className="panel"><div className="panel-heading"><div><span className="eyebrow">RIWAYAT SALDO</span><h3>Pengajuan top-up</h3></div><button className="icon-button" onClick={onRefresh}><RefreshCw size={15} /></button></div>{requests.length ? <div className="table-scroll"><table><thead><tr><th>NOMINAL</th><th>CATATAN</th><th>STATUS</th><th>DIAJUKAN</th></tr></thead><tbody>{requests.map((item) => <tr key={item.id}><td><b>{money(item.amount)}</b></td><td className="muted-cell">{item.note || "—"}</td><td><StatusBadge status={item.status} /></td><td className="muted-cell">{dateLabel(item.created_at)}</td></tr>)}</tbody></table></div> : <EmptyState icon={CreditCard} title="Belum ada pengajuan" copy="Permintaan top-up Anda akan tampil di sini." />}</section>
  </div>;
}

function UnlimitedCard({ data, user, onRefresh, notify }: { data: Dashboard | null; user: User; onRefresh: () => Promise<void>; notify: (message: string) => void }) {
  const [busy, setBusy] = useState(false);
  const price = data?.unlimited?.price ?? 0;
  const days = data?.unlimited?.days ?? 30;
  const active = Boolean(user.unlimitedActive);
  const enough = user.balance >= price;
  async function buy() {
    if (!window.confirm(`Tukar ${money(price)} dari saldo untuk paket Unlimited ${days} hari?${active ? " Masa aktif akan diperpanjang." : ""}`)) return;
    setBusy(true);
    try { await requestJson("/api/unlimited", { method: "POST" }); notify(`Paket Unlimited ${days} hari aktif.`); await onRefresh(); }
    catch (error) { notify(error instanceof Error ? error.message : "Pembelian gagal."); }
    finally { setBusy(false); }
  }
  return <section className="panel unlimited-card">
    <div className="unl-main"><span className="unl-icon"><Zap size={20} fill="currentColor" /></span><div><span className="eyebrow">PAKET UNLIMITED</span><h3>Cek sepuasnya selama {days} hari</h3><p>Tukar saldo dengan paket unlimited: hasil valid maupun tidak valid tidak memotong saldo selama paket aktif.{active && user.unlimitedUntil ? <> <b className="unl-until">Aktif sampai {dateLabel(user.unlimitedUntil)}.</b></> : null}</p></div></div>
    <div className="unl-buy"><b>{money(price)}</b><small>/ {days} hari</small><button className="btn btn-primary" disabled={busy || !enough || !price} onClick={buy}>{busy ? <LoaderCircle size={16} className="spin" /> : <Zap size={15} />} {active ? "Perpanjang" : "Tukar saldo"}</button>{!enough && price > 0 && <small className="warning-text">Saldo belum cukup</small>}</div>
  </section>;
}

function StatusBadge({ status }: { status: string }) { const label: Record<string, string> = { pending: "Menunggu", approved: "Disetujui", rejected: "Ditolak", active: "Aktif", suspended: "Ditangguhkan" }; return <span className={`status-badge status-${status}`}>{status === "active" ? <CheckCircle2 size={12} /> : status === "suspended" ? <ShieldAlert size={12} /> : <span className="status-dot" />}{label[status] ?? status}</span>; }

function DocsPage({ user, pricePerCheck, prices, onKeyCreated, notify }: { user: User; pricePerCheck: number; prices?: { ewallet: number; bank: number }; onKeyCreated: (key: string) => void; notify: (message: string) => void }) {
  const [tab, setTab] = useState<"curl" | "javascript">("curl");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState("");
  const base = typeof window !== "undefined" ? window.location.origin : (process.env.NEXT_PUBLIC_SITE_URL || "");
  const curl = `curl -G '${base}/api/v1/validate' \\\n  -H 'Authorization: Bearer cd_live_API_KEY_ANDA' \\\n  --data-urlencode 'type=ewallet' \\\n  --data-urlencode 'code=DANA' \\\n  --data-urlencode 'account_number=081234567890'`;
  const js = `const url = new URL("${base}/api/v1/validate");\nurl.search = new URLSearchParams({\n  type: "ewallet",\n  code: "DANA",\n  account_number: "081234567890",\n});\n\nconst response = await fetch(url, {\n  headers: { Authorization: "Bearer cd_live_API_KEY_ANDA" },\n});\nconst result = await response.json();`;
  async function copy(text: string, key: string) { await navigator.clipboard.writeText(text); setCopied(key); window.setTimeout(() => setCopied(""), 1500); }
  async function regenerate() { if (!window.confirm("API key aktif akan langsung dinonaktifkan. Lanjutkan membuat API key baru?")) return; setBusy(true); try { const result = await requestJson<{ apiKey: string }>("/api/auth/key", { method: "POST" }); onKeyCreated(result.apiKey); } catch (error) { notify(error instanceof Error ? error.message : "API key gagal dibuat."); } finally { setBusy(false); } }
  return <div className="page-stack"><PageIntro eyebrow="DEVELOPER CENTER" title="Integrasikan dalam hitungan menit." copy="Satu endpoint untuk verifikasi e-wallet dan rekening bank. Gunakan API key akun Anda." action={<span className="docs-online"><span /> API AVAILABLE</span>} />
    <div className="docs-layout"><div className="docs-main"><section className="panel endpoint-card"><div className="endpoint-head"><span className="method-get">GET</span><code>/api/v1/validate</code><button className="copy-endpoint" onClick={() => copy(`${base}/api/v1/validate`, "endpoint")}>{copied === "endpoint" ? <Check size={15} /> : <Clipboard size={15} />} URL</button></div><p>Validasi nama rekening melalui provider e-wallet atau bank yang terhubung.</p><div className="endpoint-details"><div><span>AUTH</span><b><Shield size={14} /> Bearer API key</b></div><div><span>BILLING</span><b><Wallet size={14} /> Valid &amp; tidak valid · Rp0 saat Unlimited</b></div><div><span>RESPONSE</span><b><Code2 size={14} /> JSON</b></div></div></section>
      <section className="panel docs-section"><div className="panel-heading"><div><span className="eyebrow">REQUEST PARAMETERS</span><h3>Parameter</h3></div></div><div className="table-scroll"><table><thead><tr><th>PARAMETER</th><th>JENIS</th><th>WAJIB</th><th>KETERANGAN</th></tr></thead><tbody><tr><td><code>type</code></td><td>string</td><td><span className="required">Ya</span></td><td><code>ewallet</code> atau <code>bank</code></td></tr><tr><td><code>code</code></td><td>string</td><td><span className="required">Ya</span></td><td>Kode provider atau 3 digit bank</td></tr><tr><td><code>account_number</code></td><td>string</td><td><span className="required">Ya</span></td><td>Nomor rekening / nomor ponsel tujuan (mis. 0812…)</td></tr><tr><td><code>initial</code></td><td>string</td><td>Tidak</td><td>Huruf awal nama pemilik (mis. <code>bu</code>) atau inisial tiap kata; dikirim ke provider dan dicocokkan dengan hasil (<code>initial_match</code>)</td></tr></tbody></table></div></section>
      <section className="panel docs-section"><div className="panel-heading"><div><span className="eyebrow">CONTOH REQUEST</span><h3>Mulai dengan contoh</h3></div><div className="code-tabs"><button className={tab === "curl" ? "active" : ""} onClick={() => setTab("curl")}>cURL</button><button className={tab === "javascript" ? "active" : ""} onClick={() => setTab("javascript")}>JavaScript</button></div></div><div className="code-block"><div className="code-block-top"><span><i /> LIVE EXAMPLE</span><button onClick={() => copy(tab === "curl" ? curl : js, "example")}>{copied === "example" ? <Check size={14} /> : <Clipboard size={14} />} Salin kode</button></div><pre>{tab === "curl" ? curl : js}</pre></div></section>
      <section className="panel docs-section"><div className="panel-heading"><div><span className="eyebrow">BANK CODE QUICK LIST</span><h3>Kode bank populer</h3></div><span className="table-count">{BANKS.length} BANK</span></div><div className="bank-chip-list">{BANKS.slice(0, 16).map((bank) => <span key={bank.code}><b>{bank.code}</b>{bank.name.replace("Bank ", "")}</span>)}<span><b>535</b>SeaBank</span><span><b>542</b>Bank Jago</span><span className="muted-bank">dan lainnya...</span></div><p className="source-note">Daftar lengkap dapat dilihat dari pilihan bank di halaman validasi. Referensi kode: <a href="https://www.jaringanprima.co.id/id/kode-bank" target="_blank" rel="noreferrer">Jaringan Prima</a> dan <a href="https://atmbersama.com/en/news/complete-2024-bank-code-list" target="_blank" rel="noreferrer">ATM Bersama</a>.</p></section></div>
      <aside className="docs-aside"><section className="panel api-key-panel"><div className="api-key-icon"><KeyRound size={19} /></div><div className="eyebrow">API KEY ANDA</div><h3>Identitas unik akun</h3><p>Masukkan API key pada header request. Jangan letakkan di kode frontend publik.</p><div className="api-key-mask"><code>{user.apiKeyPrefix}••••••••••••</code><span>HASHED</span></div><button className="btn btn-outline btn-wide" onClick={regenerate} disabled={busy}>{busy ? <LoaderCircle size={16} className="spin" /> : <RefreshCw size={15} />} Buat ulang API key</button><div className="warning-note"><ShieldAlert size={15} /> Key lama langsung tidak berlaku saat key baru dibuat.</div></section><section className="panel codes-aside"><div className="eyebrow">KODE E-WALLET</div><div className="ewallet-list">{EWALLETS.map((name) => <span key={name}><Wallet size={14} />{name}</span>)}</div></section><section className="rate-card"><div className="rate-icon"><Zap size={17} /></div><span>BIAYA PER REQUEST</span><b>{priceLabel(prices, pricePerCheck)}<span> / validasi</span></b><small>{prices && prices.ewallet !== prices.bank ? "E-wallet / Bank. " : ""}Tarif diatur oleh admin.</small></section></aside></div>
    <ResponseExample pricePerCheck={pricePerCheck} />
  </div>;
}

function ResponseExample({ pricePerCheck }: { pricePerCheck: number }) {
  const valid = { success: true, valid: true, status: "valid", name: "STEXXX", message: null, account_type: "wallet_account", initial_match: true, data: { "...": "respons mentah provider" }, billed: pricePerCheck, balance: Math.max(0, 25000 - pricePerCheck), unlimited: false, unlimited_until: null, type: "ewallet", code: "DANA", provider: "DANA", initial: "st" };
  const invalid = { success: true, valid: false, status: "invalid", name: null, message: "E-wallet account tidak valid", account_type: "wallet_account", initial_match: null, billed: pricePerCheck, balance: Math.max(0, 24900 - pricePerCheck), unlimited: false, type: "ewallet", code: "DANA" };
  const errors: [string, string, string, string][] = [
    ["400", "INVALID_TYPE / INVALID_ACCOUNT_NUMBER / INVALID_BANK_CODE / INVALID_EWALLET_CODE / INVALID_INITIAL", "Parameter tidak sesuai format.", "Tidak"],
    ["401", "UNAUTHORIZED", "API key salah atau tidak dikirim.", "Tidak"],
    ["402", "INSUFFICIENT_BALANCE", "Saldo kurang dan paket Unlimited tidak aktif.", "Tidak"],
    ["503", "API_MAINTENANCE", "API sedang maintenance oleh admin. Coba lagi nanti.", "Tidak"],
    ["403", "ACCOUNT_SUSPENDED", "Akun ditangguhkan admin.", "Tidak"],
    ["502", "UPSTREAM_UNAVAILABLE", "Provider tidak dapat dihubungi (field detail berisi kode jaringan, mis. TIMEOUT, ECONNREFUSED).", "Tidak"],
    ["502", "UPSTREAM_ERROR / UPSTREAM_UNRECOGNIZED", "Provider menolak atau respons tidak konklusif.", "Tidak"],
    ["500", "BILLING_FAILED", "Cek selesai tetapi pencatatan saldo gagal; hubungi admin sebelum mengulang.", "Tergantung"],
  ];
  return <>
    <section className="panel response-panel"><div className="panel-heading"><div><span className="eyebrow">CONTOH RESPONSE</span><h3>Akun valid</h3></div><span className="http-pill">200 OK</span></div><pre>{JSON.stringify(valid, null, 2)}</pre></section>
    <section className="panel response-panel"><div className="panel-heading"><div><span className="eyebrow">CONTOH RESPONSE</span><h3>Akun tidak valid</h3></div><span className="http-pill">200 OK</span></div><pre>{JSON.stringify(invalid, null, 2)}</pre><div className="response-foot"><span><CheckCircle2 size={14} /> request konklusif (valid maupun tidak valid) ditagih; gratis saat Unlimited aktif</span><span><Shield size={14} /> gunakan HTTPS untuk koneksi aplikasi publik</span></div></section>
    <section className="panel docs-section"><div className="panel-heading"><div><span className="eyebrow">FIELD RESPONSE</span><h3>Arti setiap field</h3></div></div><div className="table-scroll"><table><thead><tr><th>FIELD</th><th>KETERANGAN</th></tr></thead><tbody>
      <tr><td><code>success</code></td><td><code>true</code> bila permintaan berhasil diproses (termasuk hasil tidak valid). Cek nilai akun lewat <code>valid</code>.</td></tr>
      <tr><td><code>valid</code> / <code>status</code></td><td><code>true</code>/<code>valid</code> bila nama pemilik ditemukan; <code>false</code>/<code>invalid</code> bila akun tidak valid.</td></tr>
      <tr><td><code>name</code></td><td>Nama pemilik dari provider (bisa tersamar, mis. <code>STEXXX</code>). <code>null</code> bila tidak valid.</td></tr>
      <tr><td><code>message</code></td><td>Alasan dari provider, mis. <code>E-wallet account tidak valid</code>.</td></tr>
      <tr><td><code>account_type</code></td><td><code>bank_account</code> atau <code>wallet_account</code> (atau nilai <code>type</code> dari provider).</td></tr>
      <tr><td><code>initial_match</code></td><td>Hanya bila <code>initial</code> dikirim: <code>true</code>/<code>false</code> apakah inisial cocok dengan awal nama atau huruf awal tiap kata.</td></tr>
      <tr><td><code>billed</code> / <code>balance</code></td><td>Biaya request ini dan saldo setelahnya. <code>billed</code> = 0 saat Unlimited.</td></tr>
      <tr><td><code>unlimited</code> / <code>unlimited_until</code></td><td>Status paket Unlimited pada request ini dan masa berakhirnya.</td></tr>
      <tr><td><code>data</code></td><td>Respons mentah provider (untuk debugging).</td></tr>
    </tbody></table></div></section>
    <section className="panel docs-section"><div className="panel-heading"><div><span className="eyebrow">ERROR</span><h3>Kode error</h3></div></div><div className="table-scroll"><table><thead><tr><th>HTTP</th><th>CODE</th><th>KETERANGAN</th><th>DITAGIH</th></tr></thead><tbody>{errors.map(([http, code, text, billed]) => <tr key={code}><td>{http}</td><td><code>{code}</code></td><td>{text}</td><td>{billed}</td></tr>)}</tbody></table></div><p className="source-note">Format error: <code>{`{ "error": "pesan", "code": "KODE", "detail": "opsional" }`}</code>. Timeout tiap request ke provider 7 detik per percobaan; untuk bank, sistem otomatis mencoba cadangan http/https.</p></section>
    <section className="panel docs-section"><div className="panel-heading"><div><span className="eyebrow">TAGIHAN</span><h3>Aturan biaya</h3></div></div><div className="table-scroll"><table><thead><tr><th>KONDISI</th><th>SALDO</th></tr></thead><tbody>
      <tr><td>Hasil valid atau tidak valid (paket biasa)</td><td>Dipotong sesuai tarif e-wallet/bank</td></tr>
      <tr><td>Paket Unlimited aktif</td><td>Tidak dipotong, baik valid maupun tidak valid</td></tr>
      <tr><td>Provider error / tidak dapat dihubungi / respons tak dikenali</td><td>Tidak dipotong</td></tr>
    </tbody></table></div></section>
  </>;
}

function PasswordField({ label, value, onChange, show, onToggle, placeholder, autoComplete }: { label: string; value: string; onChange: (v: string) => void; show: boolean; onToggle: () => void; placeholder: string; autoComplete: string }) {
  return <label>{label}<div className="input-wrap"><KeyRound size={16} /><input type={show ? "text" : "password"} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} autoComplete={autoComplete} required /><button className="input-action" type="button" onClick={onToggle}>{show ? "Sembunyikan" : "Lihat"}</button></div></label>;
}

function ProfilePage({ user, data, onRefresh, onKeyCreated, onNavigate, notify }: { user: User; data: Dashboard | null; onRefresh: () => Promise<void>; onKeyCreated: (key: string) => void; onNavigate: (page: PageKey) => void; notify: (message: string) => void }) {
  const [name, setName] = useState(user.name);
  const [savingName, setSavingName] = useState(false);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [repeat, setRepeat] = useState("");
  const [show, setShow] = useState({ current: false, next: false, repeat: false });
  const [savingPw, setSavingPw] = useState(false);
  const [pwError, setPwError] = useState("");
  const [keyBusy, setKeyBusy] = useState(false);
  useEffect(() => { setName(user.name); }, [user.name]);
  const joined = user.createdAt ? new Intl.DateTimeFormat("id-ID", { dateStyle: "long" }).format(new Date(user.createdAt)) : "—";
  async function saveName(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSavingName(true);
    try { await requestJson("/api/auth/profile", { method: "POST", body: JSON.stringify({ name }) }); notify("Nama berhasil diperbarui."); await onRefresh(); }
    catch (error) { notify(error instanceof Error ? error.message : "Nama gagal disimpan."); }
    finally { setSavingName(false); }
  }
  async function savePassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setPwError("");
    if (next.length < 8) return setPwError("Password baru minimal 8 karakter.");
    if (next !== repeat) return setPwError("Ulangi password baru dengan benar.");
    setSavingPw(true);
    try { await requestJson("/api/auth/password", { method: "POST", body: JSON.stringify({ current, next }) }); notify("Password berhasil diganti."); setCurrent(""); setNext(""); setRepeat(""); }
    catch (error) { setPwError(error instanceof Error ? error.message : "Password gagal diganti."); }
    finally { setSavingPw(false); }
  }
  async function regenerate() {
    if (!window.confirm("API key aktif akan langsung dinonaktifkan. Lanjutkan membuat API key baru?")) return;
    setKeyBusy(true);
    try { const result = await requestJson<{ apiKey: string }>("/api/auth/key", { method: "POST" }); onKeyCreated(result.apiKey); await onRefresh(); }
    catch (error) { notify(error instanceof Error ? error.message : "API key gagal dibuat."); }
    finally { setKeyBusy(false); }
  }
  const checks = data?.checks ?? [];
  return <div className="page-stack">
    <section className="panel profile-hero">
      <div className="profile-id"><div className="avatar profile-avatar">{initials(user.name)}</div><div><h1>{user.name}</h1><p>{user.email}</p><div className="profile-badges"><span className="status-badge status-active"><CheckCircle2 size={12} /> {user.role === "admin" ? "Administrator" : "Member"}</span><span className={`status-badge status-${user.status}`}>{user.status === "active" ? "Akun aktif" : "Ditangguhkan"}</span><span className="muted-cell">Bergabung: {joined}</span></div></div></div>
      <div className="profile-balance"><span className="eyebrow">SALDO & TARIF</span><b>{money(user.balance)}</b><small>Tarif: E-wallet {money(data?.prices?.ewallet ?? data?.pricePerCheck ?? 100)} · Bank {money(data?.prices?.bank ?? data?.pricePerCheck ?? 100)}</small><div className="profile-actions"><button className="btn btn-primary" onClick={() => onNavigate("topup")}><Plus size={15} /> Top up saldo</button><button className="btn btn-outline" onClick={() => onNavigate("validate")}><Search size={15} /> Cek rekening</button></div></div>
    </section>
    <div className="profile-grid">
      <section className="panel"><div className="panel-heading"><div><span className="eyebrow">DATA PROFIL</span><h3>Profil & nama</h3></div></div><form className="topup-form" onSubmit={saveName}><label>Email / username (permanen)<div className="input-wrap input-readonly"><span className="at-sign">@</span><input value={user.email} readOnly disabled /></div></label><label>Nama lengkap<div className="input-wrap"><UserRound size={16} /><input value={name} onChange={(e) => setName(e.target.value)} minLength={2} maxLength={80} required /></div></label><button className="btn btn-primary" disabled={savingName || name.trim() === user.name || name.trim().length < 2}>{savingName ? <LoaderCircle size={16} className="spin" /> : <Check size={16} />} Simpan nama</button></form></section>
      <section className="panel"><div className="panel-heading"><div><span className="eyebrow">KEAMANAN</span><h3>Ganti password</h3></div></div><form className="topup-form" onSubmit={savePassword}><PasswordField label="Password saat ini" value={current} onChange={setCurrent} show={show.current} onToggle={() => setShow((s) => ({ ...s, current: !s.current }))} placeholder="Password saat ini" autoComplete="current-password" /><PasswordField label="Password baru (min. 8 karakter)" value={next} onChange={setNext} show={show.next} onToggle={() => setShow((s) => ({ ...s, next: !s.next }))} placeholder="Minimal 8 karakter" autoComplete="new-password" /><PasswordField label="Ulangi password baru" value={repeat} onChange={setRepeat} show={show.repeat} onToggle={() => setShow((s) => ({ ...s, repeat: !s.repeat }))} placeholder="Ketik ulang password baru" autoComplete="new-password" />{pwError && <div className="inline-error"><ShieldAlert size={16} />{pwError}</div>}<button className="btn btn-primary" disabled={savingPw || !current || !next || !repeat}>{savingPw ? <LoaderCircle size={16} className="spin" /> : <KeyRound size={16} />} Pasang password baru</button></form></section>
    </div>
    <section className="panel api-key-inline"><div className="panel-heading"><div><span className="eyebrow">KUNCI API</span><h3>API key akun</h3></div><button className="btn btn-outline" onClick={regenerate} disabled={keyBusy}>{keyBusy ? <LoaderCircle size={15} className="spin" /> : <RefreshCw size={15} />} Buat ulang key</button></div><div className="api-key-mask"><code>{user.apiKeyPrefix}••••••••••••</code><span>HASHED</span></div><div className="warning-note"><ShieldAlert size={15} /> Key hanya tampil sekali saat dibuat. Key lama langsung tidak berlaku saat key baru dibuat.</div></section>
    <section className="panel"><div className="panel-heading"><div><span className="eyebrow">RIWAYAT</span><h3>Riwayat cek terbaru</h3></div><button className="icon-button" onClick={onRefresh} title="Muat ulang"><RefreshCw size={15} /></button></div>{checks.length ? <div className="table-scroll"><table><thead><tr><th>JENIS</th><th>PROVIDER</th><th>NOMOR</th><th>BIAYA</th><th>WAKTU</th></tr></thead><tbody>{checks.map((item) => <tr key={item.id}><td>{item.check_type === "bank" ? "Bank" : "E-wallet"}</td><td><b>{item.provider_name}</b></td><td><code>{item.account_number_masked}</code></td><td>{chargeLabel(item.charged_amount)} · {resultLabel(item.result_status)}</td><td className="muted-cell">{dateLabel(item.created_at)}</td></tr>)}</tbody></table></div> : <EmptyState icon={FileClock} title="Belum ada riwayat" copy="Pengecekan Anda akan tercatat di sini." />}</section>
  </div>;
}

function MaintenanceBanner({ info, isAdmin }: { info?: MaintenanceInfo; isAdmin: boolean }) {
  if (!info?.active) return null;
  return <div className="maint-banner" role="status"><Wrench size={16} /><span><b>{info.scope === "all" ? "Layanan validasi sedang maintenance" : "Akses API key sedang maintenance"}</b>{info.message}{info.until ? ` Perkiraan selesai: ${dateLabel(info.until)}.` : ""}{isAdmin ? " (Admin tetap dapat menguji.)" : ""}</span></div>;
}

function MaintenancePanel({ notify, onRefresh }: { notify: (message: string) => void; onRefresh: () => Promise<void> }) {
  type M = { enabled: boolean; active: boolean; scope: "api" | "all"; message: string; until: string | null };
  const [state, setState] = useState<M | null>(null);
  const [form, setForm] = useState({ scope: "api" as "api" | "all", message: "", minutes: "" });
  const [busy, setBusy] = useState(false);
  const apply = (m: M) => { setState(m); setForm((f) => ({ ...f, scope: m.scope, message: m.message })); };
  useEffect(() => { (async () => { try { apply((await requestJson<{ maintenance: M }>("/api/admin/maintenance")).maintenance); } catch { /* panel tetap tampil, status dimuat ulang saat disimpan */ } })(); }, []);
  async function submit(enabled: boolean) {
    const minutes = Number(form.minutes);
    if (enabled && form.minutes.trim() && (!Number.isFinite(minutes) || minutes <= 0)) { notify("Durasi harus berupa angka menit lebih dari 0."); return; }
    setBusy(true);
    try {
      const body: Record<string, unknown> = { enabled, scope: form.scope, message: form.message };
      if (enabled && form.minutes.trim()) body.untilMinutes = Math.floor(minutes);
      const result = await requestJson<{ maintenance: M }>("/api/admin/maintenance", { method: "POST", body: JSON.stringify(body) });
      apply(result.maintenance); setForm((f) => ({ ...f, minutes: "" }));
      notify(enabled ? "Maintenance API key AKTIF. Request API key non-admin ditolak." : "Maintenance dimatikan. API key kembali normal.");
      await onRefresh();
    } catch (error) { notify(error instanceof Error ? error.message : "Maintenance gagal disimpan."); }
    finally { setBusy(false); }
  }
  const active = Boolean(state?.active);
  return <section className={`panel maint-panel ${active ? "maint-on" : ""}`}>
    <div className="panel-heading"><div><span className="eyebrow">MAINTENANCE</span><h3>Maintenance API key</h3></div><span className={`maint-pill ${active ? "on" : ""}`}><i />{active ? "AKTIF" : "NORMAL"}</span></div>
    <div className="maint-grid">
      <label>Cakupan<div className="select-wrap"><select value={form.scope} onChange={(e) => setForm((f) => ({ ...f, scope: e.target.value as "api" | "all" }))}><option value="api">Hanya akses via API key</option><option value="all">API key + cek lewat website</option></select><ChevronDown size={15} /></div></label>
      <label>Durasi otomatis selesai (menit, opsional)<div className="amount-input"><span>Mnt</span><input type="number" min={1} step={1} placeholder="kosong = sampai dimatikan manual" value={form.minutes} onChange={(e) => setForm((f) => ({ ...f, minutes: e.target.value }))} /></div></label>
      <label className="maint-wide">Pesan untuk pengguna (maks. 300 karakter)<textarea maxLength={300} rows={2} value={form.message} onChange={(e) => setForm((f) => ({ ...f, message: e.target.value }))} placeholder="API sedang dalam pemeliharaan. Silakan coba lagi beberapa saat lagi." /></label>
    </div>
    <div className="maint-actions">
      <button className="btn btn-primary" onClick={() => submit(true)} disabled={busy}>{busy ? <LoaderCircle size={16} className="spin" /> : <Wrench size={15} />} {active ? "Perbarui & tetap aktif" : "Aktifkan maintenance"}</button>
      {active && <button className="btn btn-outline" onClick={() => submit(false)} disabled={busy}><Check size={15} /> Matikan maintenance</button>}
    </div>
    <p className="maint-note"><Shield size={13} /> Saat aktif, request API key non-admin ditolak <code>503 API_MAINTENANCE</code> sebelum provider dipanggil, jadi saldo tidak terpotong. Admin dikecualikan agar bisa menguji.{state?.active && state.until ? ` Berakhir otomatis: ${dateLabel(state.until)}.` : ""}</p>
  </section>;
}

function AdminPage({ notify, onRefresh }: { notify: (message: string) => void; onRefresh: () => Promise<void> }) {
  const [pricing, setPricing] = useState({ priceEwallet: "", priceBank: "", topupMinimum: "", unlimitedPrice: "", unlimitedDays: "" });
  const [diag, setDiag] = useState<any[] | null>(null);
  const [diagBusy, setDiagBusy] = useState(false);
  const [savingPricing, setSavingPricing] = useState(false);
  const [members, setMembers] = useState<any[]>([]);
  const [stats, setStats] = useState<any>({});
  const [topups, setTopups] = useState<Topup[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("");
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState("");
  const load = useCallback(async () => {
    setLoading(true);
    try { const [memberData, topupData, settingsData] = await Promise.all([requestJson<{ members: any[]; stats: any }>("/api/admin/members"), requestJson<{ requests: Topup[] }>("/api/admin/topups"), requestJson<{ settings: { priceEwallet: number; priceBank: number; topupMinimum: number; unlimitedPrice: number; unlimitedDays: number } }>("/api/admin/settings")]); setPricing({ priceEwallet: String(settingsData.settings.priceEwallet), priceBank: String(settingsData.settings.priceBank), topupMinimum: String(settingsData.settings.topupMinimum), unlimitedPrice: String(settingsData.settings.unlimitedPrice), unlimitedDays: String(settingsData.settings.unlimitedDays) }); setMembers(memberData.members); setStats(memberData.stats); setTopups(topupData.requests); }
    catch (error) { notify(error instanceof Error ? error.message : "Panel admin tidak dapat dimuat."); }
    finally { setLoading(false); }
  }, [notify]);
  useEffect(() => { void load(); }, [load]);
  const filtered = useMemo(() => members.filter((member) => `${member.name} ${member.email}`.toLowerCase().includes(filter.toLowerCase())), [members, filter]);
  async function memberAction(userId: string, action: string, extra: Record<string, unknown> = {}) {
    setBusyId(userId);
    const messages: Record<string, string> = { adjust_balance: "Saldo berhasil disesuaikan.", suspend: "Akun ditangguhkan.", activate: "Akun diaktifkan.", grant_unlimited: "Paket unlimited ditambahkan.", revoke_unlimited: "Paket unlimited dicabut.", reset_password: "Password member direset.", delete_member: "Akun member dihapus." };
    try {
      const result = await requestJson<{ password?: string }>("/api/admin/members", { method: "POST", body: JSON.stringify({ userId, action, ...extra }) });
      notify(messages[action] ?? "Perubahan disimpan.");
      if (action === "reset_password" && result.password) window.prompt("Password baru (salin & kirim ke member):", result.password);
      await load();
    }
    catch (error) { notify(error instanceof Error ? error.message : "Aksi gagal."); }
    finally { setBusyId(""); }
  }
  function resetPassword(member: any) {
    const input = window.prompt(`Password baru untuk ${member.name}.\nKosongkan untuk dibuatkan otomatis (min. 8 karakter jika diisi):`, "");
    if (input === null) return;
    void memberAction(member.id, "reset_password", input.trim() ? { newPassword: input.trim() } : {});
  }
  function deleteMember(member: any) {
    if (!window.confirm(`Hapus akun ${member.name} (${member.email}) beserta seluruh riwayat saldo & pengecekannya? Tindakan ini tidak dapat dibatalkan.`)) return;
    void memberAction(member.id, "delete_member", { confirm: true });
  }
  function grantUnlimited(member: any) {
    const input = window.prompt(`Tambah paket unlimited untuk ${member.name} (jumlah hari):`, "30");
    if (input === null) return;
    const days = Number(input);
    if (!Number.isInteger(days) || days < 1 || days > 3650) { notify("Jumlah hari harus 1–3650."); return; }
    void memberAction(member.id, "grant_unlimited", { days });
  }
  async function runDiagnostics() {
    setDiagBusy(true); setDiag(null);
    try { const r = await requestJson<{ results: any[] }>("/api/admin/diagnostics"); setDiag(r.results); }
    catch (error) { notify(error instanceof Error ? error.message : "Tes koneksi gagal."); }
    finally { setDiagBusy(false); }
  }
  async function savePricing(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSavingPricing(true);
    try { await requestJson("/api/admin/settings", { method: "POST", body: JSON.stringify({ priceEwallet: Number(pricing.priceEwallet), priceBank: Number(pricing.priceBank), topupMinimum: Number(pricing.topupMinimum), unlimitedPrice: Number(pricing.unlimitedPrice), unlimitedDays: Number(pricing.unlimitedDays) }) }); notify("Tarif & paket unlimited berhasil disimpan."); await onRefresh(); }
    catch (error) { notify(error instanceof Error ? error.message : "Tarif gagal disimpan."); }
    finally { setSavingPricing(false); }
  }
  async function reviewTopup(requestId: string, action: "approve" | "reject") {
    setBusyId(requestId);
    try { await requestJson("/api/admin/topups", { method: "POST", body: JSON.stringify({ requestId, action }) }); notify(action === "approve" ? "Top-up disetujui dan saldo ditambahkan." : "Pengajuan top-up ditolak."); await load(); }
    catch (error) { notify(error instanceof Error ? error.message : "Review gagal."); }
    finally { setBusyId(""); }
  }
  return <div className="page-stack"><PageIntro eyebrow="ADMINISTRASI" title="Kelola akun & saldo." copy="Kontrol anggota, penyesuaian saldo, status akun, dan permintaan top-up." action={<button className="btn btn-outline" onClick={load}><RefreshCw size={15} className={loading ? "spin" : ""} /> Muat ulang</button>} />
    <div className="admin-stats"><StatCard label="Total anggota" value={String(stats.members ?? 0)} hint="Semua akun terdaftar" icon={Users}/><StatCard label="Akun aktif" value={String(stats.active ?? 0)} hint="Dapat menggunakan API" icon={CheckCircle2} accent="lime"/><StatCard label="Ditangguhkan" value={String(stats.suspended ?? 0)} hint="Akses sementara dihentikan" icon={ShieldAlert}/><StatCard label="Admin" value={String(stats.admins ?? 0)} hint="Memiliki akses panel" icon={Shield}/></div>
    <HitDashboard />
    <MaintenancePanel notify={notify} onRefresh={onRefresh} />
    <section className="panel pricing-panel"><div className="panel-heading"><div><span className="eyebrow">TARIF & BATAS</span><h3>Biaya per cek & paket Unlimited</h3></div><span className="secure-pill"><Zap size={13} /> BERLAKU LANGSUNG</span></div><form className="pricing-form pricing-wide" onSubmit={savePricing}><label>E-wallet (Rp / cek)<div className="amount-input"><span>Rp</span><input type="number" min={1} step={1} value={pricing.priceEwallet} onChange={(e) => setPricing((s) => ({ ...s, priceEwallet: e.target.value }))} required /></div></label><label>Bank (Rp / cek)<div className="amount-input"><span>Rp</span><input type="number" min={1} step={1} value={pricing.priceBank} onChange={(e) => setPricing((s) => ({ ...s, priceBank: e.target.value }))} required /></div></label><label>Minimum top-up (Rp)<div className="amount-input"><span>Rp</span><input type="number" min={1} step={1000} value={pricing.topupMinimum} onChange={(e) => setPricing((s) => ({ ...s, topupMinimum: e.target.value }))} required /></div></label><label>Harga paket Unlimited (saldo)<div className="amount-input"><span>Rp</span><input type="number" min={1} step={1} value={pricing.unlimitedPrice} onChange={(e) => setPricing((s) => ({ ...s, unlimitedPrice: e.target.value }))} required /></div></label><label>Masa aktif Unlimited (hari)<div className="amount-input"><span>Hr</span><input type="number" min={1} max={3650} step={1} value={pricing.unlimitedDays} onChange={(e) => setPricing((s) => ({ ...s, unlimitedDays: e.target.value }))} required /></div></label><button className="btn btn-primary" disabled={savingPricing}>{savingPricing ? <LoaderCircle size={16} className="spin" /> : <Check size={16} />} Simpan tarif</button></form></section>
    <section className="panel diag-panel"><div className="panel-heading"><div><span className="eyebrow">DIAGNOSIS</span><h3>Tes koneksi provider</h3></div><button className="btn btn-outline" onClick={runDiagnostics} disabled={diagBusy}>{diagBusy ? <LoaderCircle size={15} className="spin" /> : <Activity size={15} />} Jalankan tes</button></div><p className="source-note">Mengirim 1 request contoh ke tiap URL provider (e-wallet & bank). Tidak memotong saldo dan tidak menulis data.</p>{diag && <div className="table-scroll"><table><thead><tr><th>JENIS</th><th>URL</th><th>HASIL</th><th>WAKTU</th></tr></thead><tbody>{diag.map((row, i) => <tr key={i}><td>{row.type === "bank" ? "Bank" : "E-wallet"}</td><td><code>{row.base}</code></td><td>{row.reachable ? <span className="status-good"><CheckCircle2 size={12} /> HTTP {row.httpStatus} · {row.verdict}<small className="table-sub">{row.sample}</small></span> : <span className="status-bad"><ShieldAlert size={12} /> Gagal: {row.error}</span>}</td><td className="muted-cell">{row.ms} ms</td></tr>)}</tbody></table></div>}</section>
    <section className="panel admin-topups"><div className="panel-heading"><div><span className="eyebrow">TINJAU PERMINTAAN</span><h3>Top-up menunggu persetujuan</h3></div><span className="pending-count"><span className="status-dot" /> {topups.filter((t) => t.status === "pending").length} menunggu</span></div>{topups.filter((t) => t.status === "pending").length ? <div className="table-scroll"><table><thead><tr><th>ANGGOTA</th><th>NOMINAL</th><th>CATATAN</th><th>DIAJUKAN</th><th>AKSI</th></tr></thead><tbody>{topups.filter((t) => t.status === "pending").map((item) => <tr key={item.id}><td><b>{item.user_name}</b><small className="table-sub">{item.user_email}</small></td><td><b>{money(item.amount)}</b></td><td className="muted-cell">{item.note || "—"}</td><td className="muted-cell">{dateLabel(item.created_at)}</td><td><div className="table-actions"><button className="mini-action approve" disabled={busyId === item.id} onClick={() => reviewTopup(item.id, "approve")}><Check size={13} />Setujui</button><button className="mini-action reject" disabled={busyId === item.id} onClick={() => reviewTopup(item.id, "reject")}><X size={13} /></button></div></td></tr>)}</tbody></table></div> : <EmptyState icon={FileClock} title="Tidak ada pengajuan tertunda" copy="Permintaan top-up baru akan tampil di sini." />}</section>
    <section className="panel members-panel"><div className="panel-heading"><div><span className="eyebrow">DIRECTORY</span><h3>Anggota terdaftar <span className="member-count">{members.length}</span></h3></div><div className="member-search"><Search size={15} /><input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Cari nama atau email" /></div></div>{loading ? <div className="loading-line"><LoaderCircle size={18} className="spin" /> Memuat data anggota...</div> : <div className="member-list">{filtered.map((member) => <div className="member-row" key={member.id}><div className="avatar member-avatar">{initials(member.name)}</div><div className="member-info"><b>{member.name}<span className={member.role === "admin" ? "role-admin" : "role-user"}>{member.role === "admin" ? "ADMIN" : "MEMBER"}</span></b><small>{member.email}</small></div><div className="member-balance"><small>SALDO</small><b>{money(member.balance)}</b></div><div className="member-usage"><small>VALIDASI</small><b>{member.check_count ?? 0}</b></div><div className="admin-adjust"><input aria-label={`Nominal saldo untuk ${member.name}`} type="number" min="1" placeholder="Nominal" value={amounts[member.id] ?? ""} onChange={(e) => setAmounts((s) => ({ ...s, [member.id]: e.target.value }))} /><select aria-label="Arah saldo" id={`direction-${member.id}`}><option value="credit">+ Kredit</option><option value="debit">− Debit</option></select><input className="adjust-note" aria-label="Catatan penyesuaian" placeholder="Catatan" value={notes[member.id] ?? ""} onChange={(e) => setNotes((s) => ({ ...s, [member.id]: e.target.value }))} /><button className="mini-action" disabled={!amounts[member.id] || busyId === member.id} onClick={() => { const direction = (document.getElementById(`direction-${member.id}`) as HTMLSelectElement)?.value; void memberAction(member.id, "adjust_balance", { amount: Number(amounts[member.id]), direction, note: notes[member.id] || "Penyesuaian manual admin" }); }}>Atur saldo</button></div><StatusBadge status={member.status} /><button className={`mini-action ${member.status === "active" ? "suspend-action" : "approve"}`} disabled={busyId === member.id || member.role === "admin"} onClick={() => void memberAction(member.id, member.status === "active" ? "suspend" : "activate")}>{member.status === "active" ? <><ShieldAlert size={13} /> Suspend</> : <><Check size={13} /> Aktifkan</>}</button><div className="member-tools"><span className={member.unlimited_active ? "unl-badge" : "muted-cell"}>{member.unlimited_active ? <><Zap size={11} fill="currentColor" /> Unlimited s/d {dateLabel(member.unlimited_until)}</> : "Tanpa paket unlimited"}</span><button className="mini-action approve" disabled={busyId === member.id} onClick={() => grantUnlimited(member)}><Zap size={12} /> + Unlimited</button>{member.unlimited_active && <button className="mini-action" disabled={busyId === member.id} onClick={() => void memberAction(member.id, "revoke_unlimited")}>Cabut unlimited</button>}<button className="mini-action" disabled={busyId === member.id || member.role === "admin"} onClick={() => resetPassword(member)}><KeyRound size={12} /> Reset password</button><button className="mini-action suspend-action" disabled={busyId === member.id || member.role === "admin"} onClick={() => deleteMember(member)}><X size={12} /> Hapus akun</button></div></div>)}</div>}{!loading && filtered.length === 0 && <EmptyState icon={Users} title="Anggota tidak ditemukan" copy="Coba kata pencarian lain." />}</section>
    <div className="admin-caution"><Shield size={16} /><span>Penyesuaian saldo (tanpa batas nominal), reset password, dan hapus akun langsung berlaku. Setiap perubahan saldo dicatat pada ledger dengan identitas admin. Hapus akun menghapus seluruh riwayat member secara permanen.</span></div>
  </div>;
}

export default function Home() {
  const [user, setUser] = useState<User | null>(null);
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [newKey, setNewKey] = useState("");
  const [fatal, setFatal] = useState("");
  const refresh = useCallback(async () => {
    try { const result = await requestJson<Dashboard>("/api/dashboard"); setDashboard(result); setUser(result.user); }
    catch (error) { if (error instanceof Error && error.message.includes("login")) { setDashboard(null); setUser(null); } else setFatal("Database belum tersambung. Konfigurasikan DATABASE_URL pada environment server."); }
  }, []);
  useEffect(() => { (async () => { try { const result = await requestJson<{ user: User }>("/api/auth/me"); setUser(result.user); } catch { setUser(null); } finally { setLoading(false); } })(); }, []);
  useEffect(() => { if (user) void refresh(); }, [user?.id, refresh]);
  useEffect(() => { const handler = () => { const event = new CustomEvent("navigate", { detail: "topup" }); window.dispatchEvent(event); }; window.addEventListener("open-topup", handler); return () => window.removeEventListener("open-topup", handler); }, []);
  async function logout() { await fetch("/api/auth/logout", { method: "POST" }); setUser(null); setDashboard(null); }
  if (loading) return <div className="boot-screen"><Brand /><span className="boot-loader"><LoaderCircle size={18} className="spin" /> Menyiapkan workspace...</span></div>;
  if (!user) return <><AuthScreen onAuthenticated={(nextUser, apiKey) => { setUser(nextUser); setFatal(""); if (apiKey) setNewKey(apiKey); }} />{fatal && <div className="boot-error">{fatal}</div>}{newKey && <KeyModal apiKey={newKey} onClose={() => setNewKey("")} />}</>;
  return <><AppShell user={user} data={dashboard} onRefresh={refresh} onLogout={logout} onKeyCreated={setNewKey} />{newKey && <KeyModal apiKey={newKey} onClose={() => setNewKey("")} />}</>;
}
