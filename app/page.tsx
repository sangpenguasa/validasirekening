'use client';

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity, ArrowDownLeft, ArrowRight, ArrowUpRight, BadgeCheck, Banknote, BookOpen,
  Check, CheckCircle2, ChevronDown, CircleHelp, Clipboard, Code2, CreditCard, FileClock,
  Fingerprint, Gauge, KeyRound, Landmark, LayoutDashboard, LoaderCircle, LogOut, Menu,
  Plus, RefreshCw, Search, Shield, ShieldAlert, Sparkles, UserRound, Users, Wallet,
  X, Zap,
} from "lucide-react";
import { BANKS, EWALLETS } from "@/lib/banks";

type User = {
  id: string; name: string; email: string; role: "user" | "admin";
  status: "active" | "suspended"; balance: number; apiKeyPrefix: string; createdAt?: string;
};
type CheckItem = { id: string; check_type: string; code: string; provider_name: string; account_number_masked: string; charged_amount: string; created_at: string };
type LedgerItem = { id: string; delta: string; balance_after: string; kind: string; note: string; created_at: string };
type Topup = { id: string; amount: string; note: string | null; status: string; created_at: string; user_name?: string; user_email?: string };
type Dashboard = { user: User; pricePerCheck: number; prices?: { ewallet: number; bank: number }; minimumTopup: number; checks: CheckItem[]; ledger: LedgerItem[]; topups: Topup[]; checksThisMonth: number };
type PageKey = "overview" | "validate" | "topup" | "docs" | "admin" | "profile";

const money = (value: number | string) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(Number(value) || 0);
const dateLabel = (value: string) => new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
const priceLabel = (prices?: { ewallet: number; bank: number }, fallback = 100) => !prices ? money(fallback) : prices.ewallet === prices.bank ? money(prices.ewallet) : `${money(prices.ewallet)} / ${money(prices.bank)}`;
const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, headers: { "content-type": "application/json", ...(init?.headers ?? {}) }, cache: "no-store" });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Permintaan tidak berhasil.");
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
      <div className="auth-divider"><span>TERHUBUNG DENGAN</span></div>
      <div className="auth-services"><span><Landmark size={15} /> BANK</span><span><Wallet size={15} /> E-WALLET</span><span><ShieldCheckIcon /> SECURE API</span></div>
    </div><div className="auth-legal">Dengan melanjutkan, Anda menyetujui ketentuan layanan dan kebijakan privasi Validasi Rekening.</div></section>
  </main>;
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
      if (["overview", "validate", "topup", "docs", "admin", "profile"].includes(nextPage)) setPage(nextPage);
    };
    window.addEventListener("navigate", handler);
    return () => window.removeEventListener("navigate", handler);
  }, []);
  const title: Record<PageKey, string> = { overview: "Ringkasan", validate: "Validasi rekening", topup: "Top up saldo", docs: "Dokumentasi API", admin: "Kontrol admin", profile: "Profil & keamanan" };
  const navItems: { id: PageKey; label: string; icon: typeof LayoutDashboard; group?: string }[] = [
    { id: "overview", label: "Ringkasan", icon: LayoutDashboard, group: "WORKSPACE" },
    { id: "validate", label: "Cek rekening", icon: Search },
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
      <div className="sidebar-bottom"><div className="balance-rail"><div className="balance-rail-top"><span>Saldo tersedia</span><Wallet size={15} /></div><b>{money(displayUser.balance)}</b><button onClick={() => setPage("topup")}>Tambah saldo <Plus size={14} /></button></div><button className="help-link" onClick={() => setPage("docs")}><CircleHelp size={16} /> Butuh bantuan?</button><div className="user-rail"><button className="user-rail-link" onClick={() => { setPage("profile"); setMobileNav(false); }} title="Profil & keamanan"><div className="avatar">{initials(displayUser.name)}</div><span className="user-rail-name"><b>{displayUser.name}</b><small>{displayUser.email}</small></span></button><button className="logout-button" title="Keluar" onClick={onLogout}><LogOut size={16} /></button></div></div>
    </aside>
    {mobileNav && <button className="mobile-scrim" onClick={() => setMobileNav(false)} aria-label="Tutup navigasi" />}
    <main className="main-area"><header className="topbar"><div className="topbar-left"><button className="mobile-menu" onClick={() => setMobileNav(true)}><Menu size={19} /></button><span className="crumb-root">Workspace</span><span className="crumb-slash">/</span><b>{title[page]}</b></div><div className="topbar-right"><div className="system-status"><span /> Semua sistem normal</div><button className="icon-button" title="Muat ulang" onClick={reload}><RefreshCw size={16} className={loading ? "spin" : ""} /></button><button className="topbar-balance" onClick={() => setPage("topup")}><Wallet size={15} /><span>{money(displayUser.balance)}</span><Plus size={14} /></button><div className="user-menu-wrap"><button className="avatar top-avatar avatar-btn" onClick={() => setMenuOpen((v) => !v)} aria-haspopup="menu" aria-expanded={menuOpen} title="Akun">{initials(displayUser.name)}</button>{menuOpen && <><button className="menu-scrim" aria-label="Tutup menu" onClick={() => setMenuOpen(false)} /><div className="user-menu" role="menu"><div className="user-menu-head"><b>{displayUser.name}</b><small>{displayUser.email}</small></div><button role="menuitem" onClick={() => { setPage("profile"); setMenuOpen(false); }}><UserRound size={15} /> Profil & keamanan</button><button role="menuitem" onClick={() => { setPage("topup"); setMenuOpen(false); }}><Wallet size={15} /> Top up saldo</button><button role="menuitem" onClick={() => { setPage("docs"); setMenuOpen(false); }}><KeyRound size={15} /> API key</button><button role="menuitem" className="menu-danger" onClick={() => { setMenuOpen(false); onLogout(); }}><LogOut size={15} /> Keluar</button></div></>}</div></div></header>
      <div className="content-area">{page === "overview" && <OverviewPage user={displayUser} data={data} onNavigate={setPage} />}{page === "validate" && <ValidatePage user={displayUser} data={data} onSuccess={async (msg) => { notify(msg); await onRefresh(); }} />}{page === "topup" && <TopupPage data={data} user={displayUser} onRefresh={onRefresh} notify={notify} />}{page === "docs" && <DocsPage user={displayUser} pricePerCheck={data?.pricePerCheck ?? 100} prices={data?.prices} onKeyCreated={onKeyCreated} notify={notify} />}{page === "admin" && displayUser.role === "admin" && <AdminPage notify={notify} onRefresh={onRefresh} />}{page === "profile" && <ProfilePage user={displayUser} data={data} onRefresh={onRefresh} onKeyCreated={onKeyCreated} onNavigate={setPage} notify={notify} />}</div>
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
    <section className="stat-grid"><StatCard label="Saldo akun" value={money(user.balance)} hint="Tersedia untuk pengecekan" icon={Wallet} accent="lime"/><StatCard label="Pengecekan bulan ini" value={String(totalChecks).padStart(2, "0")} hint="Validasi berhasil" icon={Activity}/><StatCard label="Biaya per cek" value={priceLabel(data?.prices, data?.pricePerCheck)} hint="Hanya saat berhasil" icon={ArrowDownLeft}/><StatCard label="Pemakaian terbaru" value={money(totalSpend)} hint="Dari 8 aktivitas terakhir" icon={Gauge}/></section>
    <section className="overview-grid"><div className="panel activity-panel"><div className="panel-heading"><div><span className="eyebrow">JEJAK AKTIVITAS</span><h3>Pengecekan terbaru</h3></div><button className="text-link" onClick={() => onNavigate("validate")}>Cek rekening <ArrowRight size={14} /></button></div>{checks.length ? <div className="activity-list">{checks.slice(0, 5).map((item) => <div className="activity-row" key={item.id}><div className={`activity-icon ${item.check_type}`}><ActivityTypeIcon type={item.check_type} /></div><div className="activity-info"><b>{item.provider_name}</b><span>{item.check_type === "bank" ? "Bank" : "E-wallet"} · {item.account_number_masked}</span></div><div className="activity-meta"><span className="status-good"><CheckCircle2 size={13} /> Berhasil</span><small>{dateLabel(item.created_at)}</small></div><b className="activity-price">−{money(item.charged_amount)}</b></div>)}</div> : <EmptyState icon={FileClock} title="Belum ada aktivitas" copy="Validasi rekening pertama Anda akan muncul di sini." action="Mulai pengecekan" onClick={() => onNavigate("validate")} />}</div>
      <div className="panel quick-panel"><div className="panel-heading"><div><span className="eyebrow">AKSES CEPAT</span><h3>Yang Anda perlukan</h3></div><span className="quick-badge"><Sparkles size={13} /> READY</span></div><div className="quick-card" onClick={() => onNavigate("docs")} role="button" tabIndex={0}><div className="quick-card-icon"><Code2 size={19} /></div><div><b>Integrasikan API</b><span>Hubungkan aplikasi Anda dalam beberapa menit.</span></div><ArrowRight size={16} /></div><div className="quick-card" onClick={() => onNavigate("topup")} role="button" tabIndex={0}><div className="quick-card-icon wallet-icon"><CreditCard size={19} /></div><div><b>Isi saldo akun</b><span>Ajukan top-up agar pengecekan tetap berjalan.</span></div><ArrowRight size={16} /></div><div className="balance-tip"><span className="tip-indicator" /><span>Setiap validasi sukses dikenakan biaya <b>{priceLabel(data?.prices, data?.pricePerCheck)}</b>.</span></div></div></section>
    <section className="bottom-strip"><div><span className="bottom-strip-icon"><Shield size={18} /></span><span><b>Transaksi tercatat, data tetap minim.</b><small>Nomor rekening tidak disimpan utuh pada riwayat aktivitas.</small></span></div><button onClick={() => onNavigate("docs")}>Pelajari API <ArrowRight size={14} /></button></section>
  </div>;
}

function ActivityTypeIcon({ type }: { type: string }) { return type === "bank" ? <Landmark size={17} /> : <Wallet size={17} />; }
function StatCard({ label, value, hint, icon: Icon, accent }: { label: string; value: string; hint: string; icon: typeof Wallet; accent?: string }) { return <div className="stat-card"><div className={`stat-icon ${accent === "lime" ? "stat-lime" : ""}`}><Icon size={18} /></div><span className="stat-label">{label}</span><b className="stat-value">{value}</b><span className="stat-hint">{hint}</span></div>; }
function EmptyState({ icon: Icon, title, copy, action, onClick }: { icon: typeof FileClock; title: string; copy: string; action?: string; onClick?: () => void }) { return <div className="empty-state"><span className="empty-icon"><Icon size={20} /></span><b>{title}</b><p>{copy}</p>{action && <button className="text-link" onClick={onClick}>{action} <ArrowRight size={14} /></button>}</div>; }

function ValidatePage({ user, data, onSuccess }: { user: User; data: Dashboard | null; onSuccess: (message: string) => void }) {
  const [type, setType] = useState<"ewallet" | "bank">("ewallet");
  const [code, setCode] = useState<string>(EWALLETS[1]);
  const [accountNumber, setAccountNumber] = useState("");
  const [initial, setInitial] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ data: unknown; billed: number; balance: number; code: string; type: string } | null>(null);
  const [error, setError] = useState("");
  const options = type === "ewallet" ? EWALLETS.map((name) => ({ code: name, name })) : BANKS.map((bank) => ({ code: bank.code, name: `${bank.name} · ${bank.code}` }));
  const price = (type === "ewallet" ? data?.prices?.ewallet : data?.prices?.bank) ?? data?.pricePerCheck ?? 100;
  function changeType(next: "ewallet" | "bank") { setType(next); setCode(next === "ewallet" ? EWALLETS[1] : "535"); setResult(null); setError(""); }
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setResult(null);
    try {
      const response = await requestJson<{ success: true; data: unknown; billed: number; balance: number; code: string; type: string }>("/api/v1/validate", { method: "POST", body: JSON.stringify({ type, code, account_number: accountNumber, ...(initial.trim() ? { initial: initial.trim() } : {}) }) });
      setResult({ data: response.data, billed: response.billed, balance: response.balance, code: response.code, type: response.type });
      setAccountNumber(""); setInitial(""); onSuccess("Validasi berhasil. Saldo sudah diperbarui.");
    } catch (err) { setError(err instanceof Error ? err.message : "Validasi belum berhasil."); }
    finally { setBusy(false); }
  }
  const readable = (data?.user.balance ?? user.balance) < price;
  return <div className="page-stack"><PageIntro eyebrow="VALIDASI REKENING" title="Pastikan penerima, sebelum kirim." copy="Cek nama pemilik rekening bank dan e-wallet langsung dari workspace Anda." />
    <div className="validate-layout"><section className="panel validate-panel"><div className="panel-heading"><div><span className="eyebrow">DETAIL PENGECEKAN</span><h3>Rekening tujuan</h3></div><span className="secure-pill"><Shield size={13} /> AMAN</span></div>
      <div className="segmented"><button className={type === "ewallet" ? "selected" : ""} onClick={() => changeType("ewallet")}><Wallet size={16} /> E-wallet</button><button className={type === "bank" ? "selected" : ""} onClick={() => changeType("bank")}><Landmark size={16} /> Bank</button></div>
      <form onSubmit={submit} className="validate-form"><label>Pilih {type === "bank" ? "bank" : "e-wallet"}<div className="select-wrap"><select value={code} onChange={(e) => setCode(e.target.value)}>{options.map((option) => <option value={option.code} key={option.code}>{option.name}</option>)}</select><ChevronDown size={16} /></div></label><label>{type === "ewallet" ? "Nomor e-wallet" : "Nomor rekening"}<div className="input-wrap"><input value={accountNumber} onChange={(e) => setAccountNumber(e.target.value.replace(/[^0-9+ .-]/g, ""))} placeholder={type === "ewallet" ? "081234567890" : "901398905208"} inputMode="numeric" autoComplete="off" required /></div></label><label>{type === "ewallet" ? "Inisial e-wallet" : "Inisial bank"} <span className="optional">OPSIONAL</span><div className="input-wrap"><input value={initial} onChange={(e) => setInitial(e.target.value.replace(/[^A-Za-z .]/g, "").slice(0, 20))} placeholder={type === "ewallet" ? "contoh: da" : "contoh: bc"} autoComplete="off" autoCapitalize="none" maxLength={20} /></div></label>
        <div className="check-summary"><span><span className="summary-dot" /> Biaya pengecekan</span><b>{money(price)} <small>/ cek</small></b></div>
        {error && <div className="inline-error"><ShieldAlert size={16} />{error}</div>}
        <button className="btn btn-primary btn-wide validate-submit" disabled={busy || readable || !accountNumber.trim()}>{busy ? <><LoaderCircle size={18} className="spin" /> Menghubungi provider...</> : <><Search size={17} /> Validasi rekening <ArrowRight size={16} /></>}</button>
        {readable && <p className="form-footnote warning-text">Saldo Anda belum mencukupi. <a onClick={() => window.dispatchEvent(new CustomEvent("open-topup"))}>Ajukan top-up terlebih dahulu.</a></p>}
        <p className="form-footnote"><Shield size={13} /> Nomor rekening diteruskan ke provider untuk validasi dan tidak disimpan utuh.</p>
      </form></section>
      <aside className="panel validate-aside"><div className="aside-top"><span className="aside-emblem"><Fingerprint size={24} /></span><span className="tiny-label">VERIFIKASI REAL-TIME</span></div><h3>Hasil yang jelas,<br />sebelum transaksi.</h3><p>Data pengecekan dikirim langsung ke layanan validasi. Saldo hanya terpotong setelah provider merespons sukses.</p><div className="aside-feature"><CheckCircle2 size={16} /><span>Hasil provider ditampilkan langsung</span></div><div className="aside-feature"><CheckCircle2 size={16} /><span>Riwayat menggunakan nomor termasking</span></div><div className="aside-feature"><CheckCircle2 size={16} /><span>Saldo diperbarui secara atomik</span></div><div className="aside-limits"><span>AKUN</span><b>{user.apiKeyPrefix}••••••</b></div></aside></div>
    {result && <section className="panel result-panel"><div className="result-head"><div className="result-success"><CheckCircle2 size={19} /><span><b>Validasi berhasil</b><small>{result.type === "bank" ? "Bank" : "E-wallet"} · {result.code}</small></span></div><div className="result-charged">Biaya <b>−{money(result.billed)}</b></div></div><div className="result-json"><div className="result-json-head"><span>RESPONSE PROVIDER</span><button onClick={() => navigator.clipboard.writeText(JSON.stringify(result.data, null, 2))}><Clipboard size={14} /> Salin JSON</button></div><pre>{JSON.stringify(result.data, null, 2)}</pre></div></section>}
  </div>;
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
    <div className="topup-layout"><section className="panel topup-form-panel"><div className="panel-heading"><div><span className="eyebrow">PENGAJUAN MANUAL</span><h3>Ajukan top-up saldo</h3></div><span className="pending-count"><FileClock size={14} /> Ditinjau admin</span></div><form className="topup-form" onSubmit={submit}><label>Nominal top-up<div className="amount-input"><span>Rp</span><input type="number" min={minimum} step="1000" value={amount} onChange={(e) => setAmount(e.target.value)} required /></div></label><div className="amount-presets">{[25000, 50000, 100000, 250000].map((value) => <button type="button" className={Number(amount) === value ? "chosen" : ""} key={value} onClick={() => setAmount(String(value))}>{money(value).replace(",00", "")}</button>)}</div><label>Catatan / referensi transfer <span className="optional">OPSIONAL</span><textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Contoh: transfer BCA pukul 14.25" maxLength={200} rows={3} /></label><div className="topup-note"><Shield size={15} /><span>Permintaan ini belum menambah saldo secara otomatis. Admin akan memeriksa pembayaran dan menyetujui top-up.</span></div><button className="btn btn-primary" disabled={busy || Number(amount) < minimum}>{busy ? <LoaderCircle size={17} className="spin" /> : <><Plus size={17} /> Kirim permintaan</>}</button></form></section>
      <aside className="panel topup-info"><div className="topup-info-icon"><Banknote size={22} /></div><div className="eyebrow">PANDUAN TOP UP</div><h3>Proses yang jelas,<br />saldo tetap terkontrol.</h3><p>Setelah permintaan dibuat, sertakan referensi transfer bila tersedia. Admin akan memverifikasi dan mencatat setiap perubahan saldo.</p><div className="topup-steps"><div><i>01</i><span><b>Ajukan nominal</b><small>Minimum {money(minimum)}.</small></span></div><div><i>02</i><span><b>Tinjau oleh admin</b><small>Periksa status di riwayat pengajuan.</small></span></div><div><i>03</i><span><b>Saldo diperbarui</b><small>Saldo masuk setelah disetujui.</small></span></div></div></aside></div>
    <section className="panel"><div className="panel-heading"><div><span className="eyebrow">RIWAYAT SALDO</span><h3>Pengajuan top-up</h3></div><button className="icon-button" onClick={onRefresh}><RefreshCw size={15} /></button></div>{requests.length ? <div className="table-scroll"><table><thead><tr><th>NOMINAL</th><th>CATATAN</th><th>STATUS</th><th>DIAJUKAN</th></tr></thead><tbody>{requests.map((item) => <tr key={item.id}><td><b>{money(item.amount)}</b></td><td className="muted-cell">{item.note || "—"}</td><td><StatusBadge status={item.status} /></td><td className="muted-cell">{dateLabel(item.created_at)}</td></tr>)}</tbody></table></div> : <EmptyState icon={CreditCard} title="Belum ada pengajuan" copy="Permintaan top-up Anda akan tampil di sini." />}</section>
  </div>;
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
    <div className="docs-layout"><div className="docs-main"><section className="panel endpoint-card"><div className="endpoint-head"><span className="method-get">GET</span><code>/api/v1/validate</code><button className="copy-endpoint" onClick={() => copy(`${base}/api/v1/validate`, "endpoint")}>{copied === "endpoint" ? <Check size={15} /> : <Clipboard size={15} />} URL</button></div><p>Validasi nama rekening melalui provider e-wallet atau bank yang terhubung.</p><div className="endpoint-details"><div><span>AUTH</span><b><Shield size={14} /> Bearer API key</b></div><div><span>BILLING</span><b><Wallet size={14} /> Hanya saat sukses</b></div><div><span>RESPONSE</span><b><Code2 size={14} /> JSON</b></div></div></section>
      <section className="panel docs-section"><div className="panel-heading"><div><span className="eyebrow">REQUEST PARAMETERS</span><h3>Parameter</h3></div></div><div className="table-scroll"><table><thead><tr><th>PARAMETER</th><th>JENIS</th><th>WAJIB</th><th>KETERANGAN</th></tr></thead><tbody><tr><td><code>type</code></td><td>string</td><td><span className="required">Ya</span></td><td><code>ewallet</code> atau <code>bank</code></td></tr><tr><td><code>code</code></td><td>string</td><td><span className="required">Ya</span></td><td>Kode provider atau 3 digit bank</td></tr><tr><td><code>account_number</code></td><td>string</td><td><span className="required">Ya</span></td><td>Nomor rekening / nomor ponsel tujuan (mis. 0812…)</td></tr><tr><td><code>initial</code></td><td>string</td><td>Tidak</td><td>Inisial bank / e-wallet (mis. <code>bc</code>, <code>da</code>)</td></tr></tbody></table></div></section>
      <section className="panel docs-section"><div className="panel-heading"><div><span className="eyebrow">CONTOH REQUEST</span><h3>Mulai dengan contoh</h3></div><div className="code-tabs"><button className={tab === "curl" ? "active" : ""} onClick={() => setTab("curl")}>cURL</button><button className={tab === "javascript" ? "active" : ""} onClick={() => setTab("javascript")}>JavaScript</button></div></div><div className="code-block"><div className="code-block-top"><span><i /> LIVE EXAMPLE</span><button onClick={() => copy(tab === "curl" ? curl : js, "example")}>{copied === "example" ? <Check size={14} /> : <Clipboard size={14} />} Salin kode</button></div><pre>{tab === "curl" ? curl : js}</pre></div></section>
      <section className="panel docs-section"><div className="panel-heading"><div><span className="eyebrow">BANK CODE QUICK LIST</span><h3>Kode bank populer</h3></div><span className="table-count">{BANKS.length} BANK</span></div><div className="bank-chip-list">{BANKS.slice(0, 16).map((bank) => <span key={bank.code}><b>{bank.code}</b>{bank.name.replace("Bank ", "")}</span>)}<span><b>535</b>SeaBank</span><span><b>542</b>Bank Jago</span><span className="muted-bank">dan lainnya...</span></div><p className="source-note">Daftar lengkap dapat dilihat dari pilihan bank di halaman validasi. Referensi kode: <a href="https://www.jaringanprima.co.id/id/kode-bank" target="_blank" rel="noreferrer">Jaringan Prima</a> dan <a href="https://atmbersama.com/en/news/complete-2024-bank-code-list" target="_blank" rel="noreferrer">ATM Bersama</a>.</p></section></div>
      <aside className="docs-aside"><section className="panel api-key-panel"><div className="api-key-icon"><KeyRound size={19} /></div><div className="eyebrow">API KEY ANDA</div><h3>Identitas unik akun</h3><p>Masukkan API key pada header request. Jangan letakkan di kode frontend publik.</p><div className="api-key-mask"><code>{user.apiKeyPrefix}••••••••••••</code><span>HASHED</span></div><button className="btn btn-outline btn-wide" onClick={regenerate} disabled={busy}>{busy ? <LoaderCircle size={16} className="spin" /> : <RefreshCw size={15} />} Buat ulang API key</button><div className="warning-note"><ShieldAlert size={15} /> Key lama langsung tidak berlaku saat key baru dibuat.</div></section><section className="panel codes-aside"><div className="eyebrow">KODE E-WALLET</div><div className="ewallet-list">{EWALLETS.map((name) => <span key={name}><Wallet size={14} />{name}</span>)}</div></section><section className="rate-card"><div className="rate-icon"><Zap size={17} /></div><span>BIAYA PER REQUEST</span><b>{priceLabel(prices, pricePerCheck)}<span> / validasi</span></b><small>{prices && prices.ewallet !== prices.bank ? "E-wallet / Bank. " : ""}Tarif diatur oleh admin.</small></section></aside></div>
    <ResponseExample pricePerCheck={pricePerCheck} />
  </div>;
}

function ResponseExample({ pricePerCheck }: { pricePerCheck: number }) { return <section className="panel response-panel"><div className="panel-heading"><div><span className="eyebrow">CONTOH RESPONSE</span><h3>Format response JSON</h3></div><span className="http-pill">200 OK</span></div><pre>{JSON.stringify({ success: true, data: { name: "NAMA PEMILIK", account_number: "••••••7890" }, billed: pricePerCheck, balance: Math.max(0, 25000 - pricePerCheck), type: "ewallet", code: "DANA" }, null, 2)}</pre><div className="response-foot"><span><CheckCircle2 size={14} /> saldo hanya dipotong saat response provider sukses</span><span><Shield size={14} /> gunakan HTTPS untuk koneksi aplikasi publik</span></div></section>; }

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
    <section className="panel"><div className="panel-heading"><div><span className="eyebrow">RIWAYAT</span><h3>Riwayat cek terbaru</h3></div><button className="icon-button" onClick={onRefresh} title="Muat ulang"><RefreshCw size={15} /></button></div>{checks.length ? <div className="table-scroll"><table><thead><tr><th>JENIS</th><th>PROVIDER</th><th>NOMOR</th><th>BIAYA</th><th>WAKTU</th></tr></thead><tbody>{checks.map((item) => <tr key={item.id}><td>{item.check_type === "bank" ? "Bank" : "E-wallet"}</td><td><b>{item.provider_name}</b></td><td><code>{item.account_number_masked}</code></td><td>−{money(item.charged_amount)}</td><td className="muted-cell">{dateLabel(item.created_at)}</td></tr>)}</tbody></table></div> : <EmptyState icon={FileClock} title="Belum ada riwayat" copy="Pengecekan Anda akan tercatat di sini." />}</section>
  </div>;
}

function AdminPage({ notify, onRefresh }: { notify: (message: string) => void; onRefresh: () => Promise<void> }) {
  const [pricing, setPricing] = useState({ priceEwallet: "", priceBank: "", topupMinimum: "" });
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
    try { const [memberData, topupData, settingsData] = await Promise.all([requestJson<{ members: any[]; stats: any }>("/api/admin/members"), requestJson<{ requests: Topup[] }>("/api/admin/topups"), requestJson<{ settings: { priceEwallet: number; priceBank: number; topupMinimum: number } }>("/api/admin/settings")]); setPricing({ priceEwallet: String(settingsData.settings.priceEwallet), priceBank: String(settingsData.settings.priceBank), topupMinimum: String(settingsData.settings.topupMinimum) }); setMembers(memberData.members); setStats(memberData.stats); setTopups(topupData.requests); }
    catch (error) { notify(error instanceof Error ? error.message : "Panel admin tidak dapat dimuat."); }
    finally { setLoading(false); }
  }, [notify]);
  useEffect(() => { void load(); }, [load]);
  const filtered = useMemo(() => members.filter((member) => `${member.name} ${member.email}`.toLowerCase().includes(filter.toLowerCase())), [members, filter]);
  async function memberAction(userId: string, action: string, extra: Record<string, unknown> = {}) {
    setBusyId(userId);
    try { await requestJson("/api/admin/members", { method: "POST", body: JSON.stringify({ userId, action, ...extra }) }); notify(action === "adjust_balance" ? "Saldo berhasil disesuaikan." : "Status akun diperbarui."); await load(); }
    catch (error) { notify(error instanceof Error ? error.message : "Aksi gagal."); }
    finally { setBusyId(""); }
  }
  async function savePricing(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSavingPricing(true);
    try { await requestJson("/api/admin/settings", { method: "POST", body: JSON.stringify({ priceEwallet: Number(pricing.priceEwallet), priceBank: Number(pricing.priceBank), topupMinimum: Number(pricing.topupMinimum) }) }); notify("Tarif per cek berhasil disimpan."); await onRefresh(); }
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
    <section className="panel pricing-panel"><div className="panel-heading"><div><span className="eyebrow">TARIF & BATAS</span><h3>Biaya per cek</h3></div><span className="secure-pill"><Zap size={13} /> BERLAKU LANGSUNG</span></div><form className="pricing-form" onSubmit={savePricing}><label>E-wallet (Rp / cek)<div className="amount-input"><span>Rp</span><input type="number" min={1} step={1} value={pricing.priceEwallet} onChange={(e) => setPricing((s) => ({ ...s, priceEwallet: e.target.value }))} required /></div></label><label>Bank (Rp / cek)<div className="amount-input"><span>Rp</span><input type="number" min={1} step={1} value={pricing.priceBank} onChange={(e) => setPricing((s) => ({ ...s, priceBank: e.target.value }))} required /></div></label><label>Minimum top-up (Rp)<div className="amount-input"><span>Rp</span><input type="number" min={1} step={1000} value={pricing.topupMinimum} onChange={(e) => setPricing((s) => ({ ...s, topupMinimum: e.target.value }))} required /></div></label><button className="btn btn-primary" disabled={savingPricing}>{savingPricing ? <LoaderCircle size={16} className="spin" /> : <Check size={16} />} Simpan tarif</button></form></section>
    <section className="panel admin-topups"><div className="panel-heading"><div><span className="eyebrow">TINJAU PERMINTAAN</span><h3>Top-up menunggu persetujuan</h3></div><span className="pending-count"><span className="status-dot" /> {topups.filter((t) => t.status === "pending").length} menunggu</span></div>{topups.filter((t) => t.status === "pending").length ? <div className="table-scroll"><table><thead><tr><th>ANGGOTA</th><th>NOMINAL</th><th>CATATAN</th><th>DIAJUKAN</th><th>AKSI</th></tr></thead><tbody>{topups.filter((t) => t.status === "pending").map((item) => <tr key={item.id}><td><b>{item.user_name}</b><small className="table-sub">{item.user_email}</small></td><td><b>{money(item.amount)}</b></td><td className="muted-cell">{item.note || "—"}</td><td className="muted-cell">{dateLabel(item.created_at)}</td><td><div className="table-actions"><button className="mini-action approve" disabled={busyId === item.id} onClick={() => reviewTopup(item.id, "approve")}><Check size={13} />Setujui</button><button className="mini-action reject" disabled={busyId === item.id} onClick={() => reviewTopup(item.id, "reject")}><X size={13} /></button></div></td></tr>)}</tbody></table></div> : <EmptyState icon={FileClock} title="Tidak ada pengajuan tertunda" copy="Permintaan top-up baru akan tampil di sini." />}</section>
    <section className="panel members-panel"><div className="panel-heading"><div><span className="eyebrow">DIRECTORY</span><h3>Anggota terdaftar <span className="member-count">{members.length}</span></h3></div><div className="member-search"><Search size={15} /><input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Cari nama atau email" /></div></div>{loading ? <div className="loading-line"><LoaderCircle size={18} className="spin" /> Memuat data anggota...</div> : <div className="member-list">{filtered.map((member) => <div className="member-row" key={member.id}><div className="avatar member-avatar">{initials(member.name)}</div><div className="member-info"><b>{member.name}<span className={member.role === "admin" ? "role-admin" : "role-user"}>{member.role === "admin" ? "ADMIN" : "MEMBER"}</span></b><small>{member.email}</small></div><div className="member-balance"><small>SALDO</small><b>{money(member.balance)}</b></div><div className="member-usage"><small>VALIDASI</small><b>{member.check_count ?? 0}</b></div><div className="admin-adjust"><input aria-label={`Nominal saldo untuk ${member.name}`} type="number" min="1" placeholder="Nominal" value={amounts[member.id] ?? ""} onChange={(e) => setAmounts((s) => ({ ...s, [member.id]: e.target.value }))} /><select aria-label="Arah saldo" id={`direction-${member.id}`}><option value="credit">+ Kredit</option><option value="debit">− Debit</option></select><input className="adjust-note" aria-label="Catatan penyesuaian" placeholder="Catatan" value={notes[member.id] ?? ""} onChange={(e) => setNotes((s) => ({ ...s, [member.id]: e.target.value }))} /><button className="mini-action" disabled={!amounts[member.id] || busyId === member.id} onClick={() => { const direction = (document.getElementById(`direction-${member.id}`) as HTMLSelectElement)?.value; void memberAction(member.id, "adjust_balance", { amount: Number(amounts[member.id]), direction, note: notes[member.id] || "Penyesuaian manual admin" }); }}>Atur saldo</button></div><StatusBadge status={member.status} /><button className={`mini-action ${member.status === "active" ? "suspend-action" : "approve"}`} disabled={busyId === member.id || member.role === "admin"} onClick={() => void memberAction(member.id, member.status === "active" ? "suspend" : "activate")}>{member.status === "active" ? <><ShieldAlert size={13} /> Suspend</> : <><Check size={13} /> Aktifkan</>}</button></div>)}</div>}{!loading && filtered.length === 0 && <EmptyState icon={Users} title="Anggota tidak ditemukan" copy="Coba kata pencarian lain." />}</section>
    <div className="admin-caution"><Shield size={16} /><span>Penyesuaian saldo dan perubahan status langsung berlaku. Setiap perubahan saldo dicatat pada ledger dengan identitas admin.</span></div>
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
