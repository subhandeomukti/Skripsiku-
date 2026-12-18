export interface ShareHtmlOptions {
  appUrl: string;
  apkUrl?: string;
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeJsString(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/\n/g, '')
    .replace(/\r/g, '');
}

export const DEFAULT_PUBLIC_APP_URL =
  'https://ais-pre-6k4aswkuy246ydwr2lnp6y-208979902965.asia-east1.run.app';

export function resolvePublicShareUrl(originOrHost?: string): string {
  const raw = (originOrHost || '').trim().replace(/\/+$/, '');
  if (!raw || raw.includes('localhost') || raw.includes('127.0.0.1') || raw.includes('ais-dev-')) {
    return DEFAULT_PUBLIC_APP_URL;
  }
  return raw.startsWith('http') ? raw : `https://${raw}`;
}

function sanitizeHttpUrl(value: string, fallback = ''): string {
  const trimmed = value.trim();
  if (!trimmed) return fallback;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString().replace(/\/+$/, '');
    }
  } catch {
    // Ignore invalid URL
  }
  return fallback;
}

export function buildShareDownloadHtml({ appUrl, apkUrl = '' }: ShareHtmlOptions): string {
  const cleanAppUrl = sanitizeHttpUrl(appUrl, DEFAULT_PUBLIC_APP_URL);
  const autoInstallUrl = `${cleanAppUrl}/?autoinstall=1`;
  const cleanApkUrl = sanitizeHttpUrl(apkUrl, '');
  const primaryHref = cleanApkUrl || autoInstallUrl;

  return `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Download SkripsiKu — Aplikasi Skripsi, Makalah & Jurnal</title>
<meta name="description" content="Halaman unduh resmi SkripsiKu oleh Subhan Deo Mukti. Pasang langsung di Android & iPhone untuk menyusun Skripsi, Makalah otomatis tanpa Abstrak, dan Jurnal SINTA ber-DOI aktif.">
<link href="https://fonts.googleapis.com/css2?family=Lora:wght@600&family=Plus+Jakarta+Sans:wght@400;600&display=swap" rel="stylesheet">
<style>
:root{
  --bg:#eef3f1;
  --card:#ffffff;
  --ink:#0e2d29;
  --mute:#45625d;
  --g:#0d2e2a;
  --g-ink:#f3f7f5;
  --line:#d2dfdb;
  box-sizing:border-box;
  padding-top:env(safe-area-inset-top,0px);
  padding-bottom:env(safe-area-inset-bottom,0px);
}
@media (prefers-color-scheme:dark){
  :root{
    --bg:#223c38;
    --card:#2d4b46;
    --ink:#f1f6f4;
    --mute:#bfd2cc;
    --g:#e3efe9;
    --g-ink:#0d2e2a;
    --line:rgba(255,255,255,0.2);
    color-scheme:dark;
  }
}
*{box-sizing:border-box;margin:0}
body{
  background:var(--bg);
  color:var(--ink);
  font:16px/1.65 'Plus Jakarta Sans',system-ui,-apple-system,sans-serif;
  -webkit-font-smoothing:antialiased;
}
main{max-width:720px;margin:0 auto;padding:24px 20px 48px}
nav{display:flex;flex-wrap:wrap;gap:16px;align-items:center}
nav b{margin-right:auto;font:600 20px Lora,Georgia,serif;color:var(--ink)}
a{color:var(--g)}
nav a{text-decoration:none;font-size:14px;font-weight:600}
nav a:hover{text-decoration:underline}
h1,h2{font-family:Lora,Georgia,serif;color:var(--ink);text-wrap:balance}
h1{font-size:clamp(2.15rem,5vw,2.75rem);line-height:1.15;margin-bottom:10px}
h2{font-size:1.35rem;margin:44px 0 12px}
.hero{text-align:center;padding-top:40px}
.icon{
  width:96px;
  height:96px;
  margin:0 auto 18px;
  border-radius:24px;
  background:#0d0e0d;
  border:1px solid rgba(255,255,255,0.25);
  overflow:hidden;
  display:grid;
  place-items:center;
  box-shadow:0 14px 32px rgba(0,0,0,0.24);
}
.icon img{width:100%;height:100%;object-fit:cover;display:block}
.hero p{max-width:560px;margin:0 auto;color:var(--mute)}
.actions{display:flex;flex-wrap:wrap;gap:12px;justify-content:center;margin-top:24px}
.btn{
  display:inline-flex;
  align-items:center;
  justify-content:center;
  min-height:48px;
  padding:14px 34px;
  border-radius:99px;
  background:var(--g);
  color:var(--g-ink);
  font-weight:600;
  font-size:15px;
  text-decoration:none;
  white-space:nowrap;
  cursor:pointer;
}
.btn-secondary{
  display:inline-flex;
  align-items:center;
  justify-content:center;
  min-height:48px;
  padding:14px 24px;
  border-radius:99px;
  background:var(--card);
  color:var(--ink);
  border:1px solid var(--line);
  font-weight:600;
  font-size:14px;
  text-decoration:none;
  white-space:nowrap;
  cursor:pointer;
}
.hint{margin-top:12px;font-size:13px;color:var(--mute)}
p,li,td{color:var(--mute)}
table{
  width:100%;
  border-collapse:collapse;
  background:var(--card);
  border:1px solid var(--line);
  border-radius:12px;
  overflow:hidden;
}
th,td{text-align:left;vertical-align:top;padding:13px 14px;border-bottom:1px solid var(--line);font-size:15px}
tr:last-child th,tr:last-child td{border-bottom:0}
th{width:34%;color:var(--ink);font-weight:600}
.platform-tabs{display:inline-flex;gap:4px;padding:4px;background:var(--card);border:1px solid var(--line);border-radius:12px;margin-bottom:14px}
.tab-btn{
  min-height:40px;
  padding:8px 16px;
  border:0;
  border-radius:8px;
  background:transparent;
  color:var(--mute);
  font:600 13px 'Plus Jakarta Sans',system-ui,sans-serif;
  cursor:pointer;
}
.tab-btn.active{background:var(--g);color:var(--g-ink)}
ol{padding-left:22px;background:var(--card);border:1px solid var(--line);border-radius:12px;padding-top:16px;padding-bottom:16px;padding-right:18px}
ol li{padding-left:4px;margin-bottom:8px}
ol li:last-child{margin-bottom:0}
details{
  background:var(--card);
  border:1px solid var(--line);
  border-radius:12px;
  padding:14px 16px;
  margin-bottom:10px;
}
summary{cursor:pointer;font-weight:600;color:var(--ink)}
details p{margin-top:8px;font-size:15px}
footer{
  margin-top:44px;
  border-top:1px solid var(--line);
  padding-top:18px;
  font-size:14px;
  color:var(--mute);
  display:flex;
  flex-wrap:wrap;
  justify-content:space-between;
  gap:8px;
}
@media (max-width:480px){
  th{width:40%}
  .btn,.btn-secondary{width:100%}
}
</style>
</head>
<body>
<main>
  <nav>
    <b>SkripsiKu</b>
    <a href="#fitur">Fitur</a>
    <a href="#pasang">Cara pasang</a>
    <a href="#faq">FAQ</a>
  </nav>

  <section class="hero">
    <div class="icon"><img src="${escapeHtmlAttr(cleanAppUrl)}/pwa-192x192.png" alt="Logo SkripsiKu" width="96" height="96"></div>
    <h1>SkripsiKu</h1>
    <p>Workspace penulisan Skripsi (Bab I–V), Makalah otomatis dari unggah cover (tanpa Abstrak), serta Jurnal SINTA ber-DOI aktif dengan ekspor Word (.docx).</p>
    <div class="actions">
      <a class="btn" id="apk" href="${escapeHtmlAttr(primaryHref)}" target="_blank" rel="noopener">${cleanApkUrl ? 'Download APK Android' : 'Buka & Pasang SkripsiKu'}</a>
      <a class="btn-secondary" id="openWeb" href="${escapeHtmlAttr(cleanAppUrl)}" target="_blank" rel="noopener" style="display:none">Buka Versi Web</a>
    </div>
    <p class="hint" id="deviceHint">Siap dipasang langsung di Android, iPhone (iOS), maupun laptop tanpa langkah rumit.</p>
  </section>

  <h2>Detail aplikasi</h2>
  <table>
    <tr><th>Nama</th><td>SkripsiKu</td></tr>
    <tr><th>Developer</th><td>Subhan Deo Mukti (<a href="mailto:subhandeomukti@gmail.com">subhandeomukti@gmail.com</a>)</td></tr>
    <tr><th>Kategori</th><td>Pendidikan &amp; Riset Akademik</td></tr>
    <tr><th>Untuk</th><td>Mahasiswa penyusun Skripsi, Makalah, dan Artikel Jurnal</td></tr>
    <tr><th>Perangkat</th><td>Android, iPhone / iPad (iOS), dan Browser Desktop</td></tr>
    <tr><th>Format ekspor</th><td>Microsoft Word (.docx)</td></tr>
  </table>

  <h2 id="fitur">Fitur unggulan</h2>
  <table>
    <tr><th>Skripsi (Bab I–V)</th><td>Manajemen naskah dari Abstrak sampai Bab V lengkap dengan pedoman dan upload template kampus.</td></tr>
    <tr><th>Makalah otomatis</th><td>Unggah cover saja (Word/PDF/foto), langsung tersusun Kata Pengantar, Daftar Isi, Bab I–III, dan Daftar Pustaka tanpa Abstrak.</td></tr>
    <tr><th>Jurnal SINTA &amp; DOI</th><td>Pencarian referensi SINTA &amp; global ber-DOI aktif teruji di doi.org serta audit daftar pustaka.</td></tr>
    <tr><th>Parafrase AI &amp; Ekspor</th><td>Menghaluskan kalimat sesuai EYD V dengan catatan kaki/sitasi terjaga lalu ekspor rapi ke .docx.</td></tr>
  </table>

  <h2 id="pasang">Cara pasang di HP</h2>
  <div class="platform-tabs" role="tablist" aria-label="Pilih perangkat">
    <button type="button" class="tab-btn active" id="tabAndroid" onclick="setGuide('android')">Android</button>
    <button type="button" class="tab-btn" id="tabIos" onclick="setGuide('ios')">iPhone / iPad (iOS)</button>
  </div>
  <ol id="steps">
    <li>Ketuk tombol “Buka &amp; Pasang SkripsiKu” di atas.</li>
    <li>Jika dibuka dari WhatsApp/Telegram, pilih buka di Chrome agar pop-up pemasangan muncul.</li>
    <li>Ketuk “Instal” / “Tambahkan ke layar utama” saat diminta — ikon SkripsiKu langsung muncul di HP.</li>
  </ol>

  <h2 id="faq">Pertanyaan umum</h2>
  <details>
    <summary>Apa itu SkripsiKu?</summary>
    <p>SkripsiKu adalah ruang kerja akademik terpadu untuk menyusun Skripsi, Makalah kuliah, dan Artikel Jurnal ilmiah berbahasa Indonesia.</p>
  </details>
  <details>
    <summary>Bagaimana cara membuat Makalah dari cover saja?</summary>
    <p>Pilih menu Makalah, unggah berkas cover (.docx, .pdf, atau foto), lalu sistem otomatis menyusun Kata Pengantar, Daftar Isi, Bab I Pendahuluan, Bab II Pembahasan, Bab III Penutup, dan Daftar Pustaka tanpa Abstrak.</p>
  </details>
  <details>
    <summary>Apakah bisa dipasang di Android dan iPhone tanpa Play Store?</summary>
    <p>Bisa. Buka tautan menggunakan Chrome (Android) atau Safari (iPhone/iPad), lalu pilih Pasang Aplikasi atau Tambahkan ke Layar Utama.</p>
  </details>
  <details>
    <summary>Apakah hasilnya bisa dibuka di Microsoft Word?</summary>
    <p>Bisa. Seluruh naskah beserta sampul, catatan kaki, dan daftar pustaka diekspor ke format Word (.docx).</p>
  </details>

  <footer>
    <span>SkripsiKu — Subhan Deo Mukti</span>
    <span>subhandeomukti@gmail.com</span>
  </footer>
</main>
<script>
// Tautan aplikasi live SkripsiKu & opsional file .apk langsung
var APP_URL = "${escapeJsString(cleanAppUrl)}";
var APK_URL = "${escapeJsString(cleanApkUrl)}";

var ua = navigator.userAgent || "";
var isIOS = /iPad|iPhone|iPod/.test(ua) && !window.MSStream;
var isAndroid = /Android/i.test(ua);
var isInApp = /FBAN|FBAV|Instagram|Line\\/|WhatsApp|MicroMessenger|wv\\)/i.test(ua);

var btn = document.getElementById("apk");
var openWebBtn = document.getElementById("openWeb");
var hint = document.getElementById("deviceHint");

function setGuide(platform) {
  var tabA = document.getElementById("tabAndroid");
  var tabI = document.getElementById("tabIos");
  var steps = document.getElementById("steps");
  tabA.classList.toggle("active", platform === "android");
  tabI.classList.toggle("active", platform === "ios");

  if (APK_URL && platform === "android") {
    steps.innerHTML =
      "<li>Ketuk tombol “Download APK Android” di atas.</li>" +
      "<li>Buka berkas .apk yang selesai diunduh.</li>" +
      "<li>Izinkan pemasangan dari sumber ini jika diminta, lalu ketuk Instal.</li>";
    return;
  }

  if (platform === "ios") {
    steps.innerHTML =
      "<li>Ketuk tombol “Buka & Pasang SkripsiKu” dengan browser Safari.</li>" +
      "<li>Ketuk ikon Bagikan (Share) di bagian bawah layar iPhone atau iPad.</li>" +
      "<li>Pilih “Tambahkan ke Layar Utama” (Add to Home Screen), lalu ketuk Tambah.</li>";
  } else {
    steps.innerHTML =
      "<li>Ketuk tombol “Buka & Pasang SkripsiKu” di atas.</li>" +
      "<li>Jika dibuka dari WhatsApp/Telegram, ketuk menu titik tiga lalu pilih Buka di Chrome.</li>" +
      "<li>Ketuk “Instal” / “Install App” pada pop-up Chrome — aplikasi langsung terpasang di HP.</li>";
  }
}

if (APK_URL) {
  btn.href = APK_URL;
  btn.textContent = "Download APK Android";
  openWebBtn.style.display = "inline-flex";
  openWebBtn.href = APP_URL + "/?autoinstall=1";
  hint.textContent = "Tersedia file instalasi APK Android langsung maupun akses instan untuk iPhone & laptop.";
  setGuide(isIOS ? "ios" : "android");
} else if (isAndroid && isInApp) {
  var hostPath = (APP_URL + "/?autoinstall=1").replace(/^https?:\\/\\//, "");
  btn.href = "intent://" + hostPath + "#Intent;scheme=https;package=com.android.chrome;end";
  btn.removeAttribute("target");
  btn.textContent = "Buka & Pasang di Chrome";
  openWebBtn.style.display = "inline-flex";
  openWebBtn.href = APP_URL + "/?autoinstall=1";
  hint.textContent = "Terdeteksi dibuka dari browser chat. Ketuk tombol utama untuk langsung membuka Chrome dan memasang SkripsiKu.";
  setGuide("android");
} else if (isIOS) {
  btn.href = APP_URL + "/?autoinstall=1";
  btn.textContent = "Buka SkripsiKu di Safari";
  hint.textContent = "Terdeteksi iPhone / iPad. Buka di Safari lalu pilih Bagikan -> Tambahkan ke Layar Utama.";
  setGuide("ios");
} else {
  btn.href = APP_URL + "/?autoinstall=1";
  setGuide("android");
}
</script>
</body>
</html>
`;
}
