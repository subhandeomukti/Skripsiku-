import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  FileDown,
  PlusSquare,
  Search,
  Share,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import type { Thesis, ThesisChapter } from '../types/thesis';
import { buildShareDownloadHtml, resolvePublicShareUrl } from '../utils/shareHtmlBuilder';

interface ApkDownloadViewProps {
  activeThesis?: Thesis | null;
  chapters?: Record<string, ThesisChapter>;
}

type MobilePlatform = 'android' | 'ios';
type PreviewScreen = 'welcome' | 'editor' | 'parafrase' | 'ekspor';

export function ApkDownloadView({ activeThesis, chapters = {} }: ApkDownloadViewProps) {
  const {
    isInstallable,
    isInstalled,
    isIOS,
    isInAppBrowser,
    isInIframe,
    chromeIntentUrl,
    install,
  } = usePWAInstall();
  const [platform, setPlatform] = useState<MobilePlatform>('android');
  const [previewScreen, setPreviewScreen] = useState<PreviewScreen>('welcome');
  const [installing, setInstalling] = useState(false);
  const [installStatus, setInstallStatus] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedDownloadPage, setCopiedDownloadPage] = useState(false);
  const [downloadedHtml, setDownloadedHtml] = useState(false);
  const [shareAppUrl, setShareAppUrl] = useState(() =>
    typeof window !== 'undefined'
      ? resolvePublicShareUrl(window.location.origin)
      : resolvePublicShareUrl()
  );
  const [customApkUrl, setCustomApkUrl] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  useEffect(() => {
    if (isIOS) {
      setPlatform('ios');
    }
  }, [isIOS]);

  const studentAutoInstallUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/?autoinstall=1` : '/?autoinstall=1';

  useEffect(() => {
    if (typeof window === 'undefined') return;
    void QRCode.toDataURL(studentAutoInstallUrl, {
      width: 160,
      margin: 1,
      color: { dark: '#0F1E15', light: '#F2F6EE' },
    })
      .then(setQrDataUrl)
      .catch(() => {});
  }, [studentAutoInstallUrl]);

  const handleCopyAppLink = async () => {
    if (!studentAutoInstallUrl) return;
    try {
      if (navigator.share) {
        await navigator.share({
          title: 'SkripsiKu — Aplikasi Skripsi & Riset',
          text: 'Buka tautan ini untuk langsung memasang aplikasi SkripsiKu ke layar utama HP:',
          url: studentAutoInstallUrl,
        });
        return;
      }
    } catch {
      // Fallback to clipboard copy when native share is dismissed or unavailable
    }
    try {
      await navigator.clipboard.writeText(studentAutoInstallUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2400);
    } catch {
      setInstallStatus(`Salin tautan berikut lalu kirim ke mahasiswa: ${studentAutoInstallUrl}`);
    }
  };

  const handleDownloadShareHtml = () => {
    const htmlContent = buildShareDownloadHtml({
      appUrl: shareAppUrl,
      apkUrl: customApkUrl,
    });
    const blob = new Blob([htmlContent], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'Download-SkripsiKu.html';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setDownloadedHtml(true);
    setTimeout(() => setDownloadedHtml(false), 2500);
  };

  const handleCopyDownloadPageUrl = async () => {
    const pageUrl = `${resolvePublicShareUrl(shareAppUrl)}/download`;
    try {
      await navigator.clipboard.writeText(pageUrl);
      setCopiedDownloadPage(true);
      setTimeout(() => setCopiedDownloadPage(false), 2400);
    } catch {
      setInstallStatus(`Salin tautan halaman unduh: ${pageUrl}`);
    }
  };

  const handleDirectInstall = async () => {
    setInstalling(true);
    setInstallStatus(null);
    try {
      const accepted = await install();
      if (accepted) {
        setInstallStatus(
          'SkripsiKu langsung terpasang ke perangkat Anda lengkap dengan ikon resmi dan mode layar penuh.'
        );
        return;
      }
    } finally {
      setInstalling(false);
    }

    if (platform === 'ios') {
      setInstallStatus(
        'Di iPhone/iPad Safari: ketuk tombol Bagikan (Share) di bawah layar lalu pilih "Tambahkan ke Layar Utama" — aplikasi langsung terpasang.'
      );
      return;
    }

    if (isInAppBrowser) {
      setInstallStatus(
        'Tautan dibuka di browser aplikasi chat (WhatsApp/Telegram). Ketuk tombol "Buka di Chrome (1 Ketuk)" di atas agar pop-up instalasi otomatis muncul.'
      );
      return;
    }

    setInstallStatus(
      'Pop-up instalasi Chrome belum muncul atau baru saja ditutup. Ketuk menu Chrome (⋮) -> Install app jika belum terpasang otomatis.'
    );
  };

  const totalWords = Object.values(chapters).reduce((sum, ch) => sum + (ch.wordCount || 0), 0);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 pb-28 md:pb-10 space-y-8">
      {/* Header & Platform Switcher */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#F2F6EE]">
            Pasang Langsung di Android & iOS
          </h1>
          <p className="text-xs sm:text-sm text-[#AFC2B2] mt-1">
            Instalasi 1 ketuk langsung ke layar utama ponsel mahasiswa tanpa unduh ZIP dan tanpa langkah berbelit.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 glass-subpanel rounded-xl text-xs shrink-0 self-start md:self-auto">
          <button
            type="button"
            onClick={() => {
              setPlatform('android');
              setInstallStatus(null);
            }}
            className={`px-3.5 py-2 rounded-lg font-semibold transition-colors whitespace-nowrap cursor-pointer min-h-[40px] ${
              platform === 'android'
                ? 'bg-[#CFE0BE] text-[#0E1E14]'
                : 'text-[#AFC2B2] hover:text-[#F2F6EE]'
            }`}
          >
            Android
          </button>
          <button
            type="button"
            onClick={() => {
              setPlatform('ios');
              setInstallStatus(null);
            }}
            className={`px-3.5 py-2 rounded-lg font-semibold transition-colors whitespace-nowrap cursor-pointer min-h-[40px] ${
              platform === 'ios'
                ? 'bg-[#CFE0BE] text-[#0E1E14]'
                : 'text-[#AFC2B2] hover:text-[#F2F6EE]'
            }`}
          >
            iOS
          </button>
        </div>
      </div>

      {/* Main Split: Left 1-Tap Direct Install & Share Link, Right Interactive Phone Preview */}
      <div className="grid lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 space-y-6 animate-glass-enter">
          {platform === 'android' ? (
            <div className="glass-panel rounded-3xl p-6 space-y-5">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#CFE0BE]">
                    <span>Android 8.0+</span>
                    <span aria-hidden="true">·</span>
                    <span>Tanpa Ekstrak ZIP</span>
                    <span aria-hidden="true">·</span>
                    <span>Pasang 1 Ketuk</span>
                  </div>
                  <h2 className="font-serif text-2xl font-semibold text-[#F2F6EE]">
                    Pasang Langsung SkripsiKu di Android
                  </h2>
                  <p className="text-xs sm:text-sm text-[#AFC2B2] leading-relaxed">
                    Saat mahasiswa membuka tautan dan menekan tombol pasang, aplikasi langsung terpasang ke layar utama Android lengkap dengan ikon resmi, mode layar penuh, dan akses offline.
                  </p>
                </div>
                <img
                  src="/assets/aistudio/Ikon_SkripsiKu__Topi_Wisuda_dan_Buku_bdbd8e32.png"
                  alt="Ikon SkripsiKu Android"
                  className="w-20 h-20 rounded-2xl shrink-0 border border-white/20 shadow-lg object-cover"
                />
              </div>

              {isInstalled ? (
                <div className="p-4 rounded-2xl bg-[#CFE0BE]/15 border border-[#CFE0BE]/35 text-xs sm:text-sm text-[#F2F6EE] flex items-center gap-2.5">
                  <CheckCircle2 className="w-5 h-5 text-[#CFE0BE] shrink-0" />
                  <span>SkripsiKu sudah terpasang dan berjalan sebagai aplikasi mandiri di perangkat Anda.</span>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-3">
                  {isInAppBrowser ? (
                    <a
                      href={chromeIntentUrl}
                      className="btn-sage inline-flex items-center gap-2 px-5 py-3 rounded-full text-sm whitespace-nowrap min-h-[46px]"
                    >
                      <ExternalLink className="w-4 h-4" />
                      <span>Buka &amp; Pasang di Chrome (1 Ketuk)</span>
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleDirectInstall()}
                      disabled={installing}
                      className="btn-sage inline-flex items-center gap-2 px-5 py-3 rounded-full text-sm whitespace-nowrap cursor-pointer min-h-[46px] disabled:opacity-70"
                    >
                      <Download className="w-4 h-4" />
                      <span>
                        {installing
                          ? 'Menyiapkan Pemasangan...'
                          : isInstallable
                          ? 'Pasang Aplikasi Sekarang (1 Ketuk)'
                          : 'Pasang Aplikasi Langsung'}
                      </span>
                    </button>
                  )}

                  {isInIframe && !isInAppBrowser && (
                    <a
                      href={studentAutoInstallUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-glass inline-flex items-center gap-2 px-5 py-3 rounded-full text-sm font-medium whitespace-nowrap min-h-[46px]"
                    >
                      <ExternalLink className="w-4 h-4 text-[#CFE0BE]" />
                      <span>Buka di Tab Chrome</span>
                    </a>
                  )}

                  <button
                    type="button"
                    onClick={() => void handleCopyAppLink()}
                    className="btn-glass inline-flex items-center gap-2 px-4 py-3 rounded-full text-xs sm:text-sm font-medium whitespace-nowrap cursor-pointer min-h-[46px]"
                  >
                    {copiedLink ? <Check className="w-4 h-4 text-[#CFE0BE]" /> : <Copy className="w-4 h-4 text-[#CFE0BE]" />}
                    <span>{copiedLink ? 'Tautan Siap Dikirim!' : 'Kirim / Salin Link ke Mahasiswa'}</span>
                  </button>
                </div>
              )}

              {installStatus && (
                <div className="p-3.5 rounded-xl bg-[#CFE0BE]/15 border border-[#CFE0BE]/30 text-xs text-[#F2F6EE] leading-relaxed">
                  {installStatus}
                </div>
              )}

              <div className="grid sm:grid-cols-2 gap-3 pt-2 border-t border-white/10 text-xs text-[#AFC2B2]">
                <div className="flex items-start gap-2">
                  <Smartphone className="w-4 h-4 text-[#CFE0BE] shrink-0 mt-0.5" />
                  <span>Sekali ketuk langsung muncul ikon aplikasi SkripsiKu di layar utama HP mahasiswa.</span>
                </div>
                <div className="flex items-start gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#CFE0BE] shrink-0 mt-0.5" />
                  <span>Aman tanpa peringatan sumber tak dikenal &amp; selalu mendapat pembaruan otomatis.</span>
                </div>
              </div>
            </div>
          ) : (
            <div className="glass-panel rounded-3xl p-6 space-y-5">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#CFE0BE]">
                    <span>iOS 15.0+ & iPadOS</span>
                    <span aria-hidden="true">·</span>
                    <span>Tanpa App Store</span>
                    <span aria-hidden="true">·</span>
                    <span>No Auto-Zoom</span>
                  </div>
                  <h2 className="font-serif text-2xl font-semibold text-[#F2F6EE]">
                    Pasang Langsung di iPhone & iPad
                  </h2>
                  <p className="text-xs sm:text-sm text-[#AFC2B2] leading-relaxed">
                    Langsung pasang SkripsiKu ke Home Screen iPhone atau iPad lewat Safari dengan ikon aplikasi resmi dan dukungan Dynamic Island.
                  </p>
                </div>
                <img
                  src="/assets/aistudio/Ikon_SkripsiKu__Topi_Wisuda_dan_Buku_bdbd8e32.png"
                  alt="Ikon SkripsiKu iOS"
                  className="w-20 h-20 rounded-2xl shrink-0 border border-white/20 shadow-lg object-cover"
                />
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => void handleDirectInstall()}
                  className="btn-sage inline-flex items-center gap-2 px-5 py-3 rounded-full text-sm whitespace-nowrap cursor-pointer min-h-[46px]"
                >
                  <Share className="w-4 h-4" />
                  <span>Pasang ke Layar Utama iPhone</span>
                </button>

                {isInIframe && (
                  <a
                    href={studentAutoInstallUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-glass inline-flex items-center gap-2 px-5 py-3 rounded-full text-sm font-medium whitespace-nowrap min-h-[46px]"
                  >
                    <ExternalLink className="w-4 h-4 text-[#CFE0BE]" />
                    <span>Buka di Tab Safari</span>
                  </a>
                )}

                <button
                  type="button"
                  onClick={() => void handleCopyAppLink()}
                  className="btn-glass inline-flex items-center gap-2 px-4 py-3 rounded-full text-xs sm:text-sm font-medium whitespace-nowrap cursor-pointer min-h-[46px]"
                >
                  {copiedLink ? <Check className="w-4 h-4 text-[#CFE0BE]" /> : <Copy className="w-4 h-4 text-[#CFE0BE]" />}
                  <span>{copiedLink ? 'Tautan Siap Dikirim!' : 'Kirim / Salin Link ke iPhone'}</span>
                </button>
              </div>

              {installStatus && (
                <div className="p-3.5 rounded-xl bg-[#CFE0BE]/15 border border-[#CFE0BE]/30 text-xs text-[#F2F6EE] leading-relaxed">
                  {installStatus}
                </div>
              )}

              <div className="p-4 rounded-2xl glass-subpanel space-y-2.5 text-xs text-[#AFC2B2]">
                <div className="font-semibold text-[#F2F6EE]">
                  Pasang ke Home Screen Safari:
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <Share className="w-3.5 h-3.5 text-[#CFE0BE] shrink-0" />
                  <span>
                    Ketuk <strong className="text-[#F2F6EE]">Bagikan (Share)</strong> di Safari &rarr;{' '}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <PlusSquare className="w-3.5 h-3.5 text-[#CFE0BE]" />
                    <strong className="text-[#F2F6EE]">Tambahkan ke Layar Utama</strong>
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* App Icon Preview & QR Scan when Installing on Phone */}
          <div className="glass-panel rounded-3xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              <img
                src="/assets/aistudio/Ikon_SkripsiKu__Topi_Wisuda_dan_Buku_bdbd8e32.png"
                alt="Ikon Launcher SkripsiKu di Android & iOS"
                className="w-16 h-16 rounded-2xl border border-white/20 shadow-md shrink-0 object-cover"
              />
              <div className="min-w-0 space-y-1">
                <div className="text-xs font-semibold text-[#CFE0BE]">
                  Bagikan QR atau Link Langsung ke Mahasiswa
                </div>
                <p className="text-xs text-[#AFC2B2] leading-relaxed">
                  Mahasiswa cukup memindai QR ini atau membuka tautan yang dibagikan untuk langsung memunculkan pemasangan SkripsiKu di ponselnya.
                </p>
              </div>
            </div>
            {qrDataUrl && (
              <div className="flex items-center gap-2 shrink-0 self-center sm:self-auto bg-[#F2F6EE] p-1.5 rounded-2xl border border-white/25 shadow-md">
                <img
                  src={qrDataUrl}
                  alt="QR Pasang SkripsiKu"
                  className="w-20 h-20 rounded-xl"
                />
              </div>
            )}
          </div>

          {/* Shareable Standalone HTML Card (Ready to send via WhatsApp / Email / Website) */}
          <div className="glass-panel rounded-3xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs font-medium text-[#CFE0BE]">
                  <FileCode2 className="w-4 h-4 shrink-0" />
                  <span>File HTML Mandiri Siap Sebar</span>
                </div>
                <h3 className="font-serif text-xl font-semibold text-[#F2F6EE]">
                  Unduh Halaman Share HTML (Download-SkripsiKu.html)
                </h3>
                <p className="text-xs text-[#AFC2B2] leading-relaxed">
                  Unduh berkas HTML tunggal untuk langsung dibagikan lewat WhatsApp, Telegram, atau diunggah ke web/Google Drive agar mahasiswa bisa mengakses &amp; memasang SkripsiKu di Android dan iPhone.
                </p>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#D6E3D2] mb-1">
                  Link Aplikasi SkripsiKu
                </label>
                <input
                  type="url"
                  value={shareAppUrl}
                  onChange={(e) => setShareAppUrl(e.target.value)}
                  placeholder="https://..."
                  className="glass-input w-full px-3 py-2 text-base sm:text-xs rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#D6E3D2] mb-1">
                  Link File .APK Langsung (Opsional)
                </label>
                <input
                  type="url"
                  value={customApkUrl}
                  onChange={(e) => setCustomApkUrl(e.target.value)}
                  placeholder="Kosongkan agar otomatis buka & pasang"
                  className="glass-input w-full px-3 py-2 text-base sm:text-xs rounded-xl"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleDownloadShareHtml}
                className="btn-sage inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-xs sm:text-sm font-semibold whitespace-nowrap cursor-pointer min-h-[44px]"
              >
                {downloadedHtml ? <Check className="w-4 h-4" /> : <Download className="w-4 h-4" />}
                <span>
                  {downloadedHtml
                    ? 'Berkas HTML Terunduh!'
                    : 'Unduh Download-SkripsiKu.html'}
                </span>
              </button>

              <a
                href={`/download${customApkUrl.trim() ? `?apkUrl=${encodeURIComponent(customApkUrl.trim())}` : ''}`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-glass inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-xs font-medium whitespace-nowrap min-h-[44px]"
              >
                <ExternalLink className="w-3.5 h-3.5 text-[#CFE0BE]" />
                <span>Buka Halaman /download</span>
              </a>

              <button
                type="button"
                onClick={() => void handleCopyDownloadPageUrl()}
                className="btn-glass inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-xs font-medium whitespace-nowrap cursor-pointer min-h-[44px]"
              >
                {copiedDownloadPage ? (
                  <Check className="w-3.5 h-3.5 text-[#CFE0BE]" />
                ) : (
                  <Copy className="w-3.5 h-3.5 text-[#CFE0BE]" />
                )}
                <span>{copiedDownloadPage ? 'Link /download Tersalin!' : 'Salin Link /download'}</span>
              </button>
            </div>
          </div>

          {/* Shared Mobile Capabilities Matrix */}
          <div className="glass-panel rounded-3xl p-6 space-y-4">
            <h3 className="font-serif text-xl font-semibold text-[#F2F6EE]">
              Optimasi Aplikasi di Android & iOS
            </h3>
            <div className="grid sm:grid-cols-2 gap-3 text-xs text-[#AFC2B2]">
              {[
                'Bilah dock kaca bawah layar otomatis tersembunyi saat keyboard ponsel aktif',
                'Ukuran input 16px pada mobile agar iOS Safari bebas zoom otomatis saat mengetik',
                'Target sentuh ergonomis minimal 44–48 px + touch-action anti-delay',
                'Safe Area penuh untuk iPhone Dynamic Island, Notch & Home Bar',
                'Editor Abstrak–Bab V & Makalah dengan pemilih bagian cepat satu tangan',
                'Cache Service Worker aktif agar naskah tetap lancar dibuka dari layar utama',
              ].map((item) => (
                <div key={item} className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#CFE0BE] shrink-0 mt-0.5" />
                  <span>{item}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Interactive Glassmorphism Mobile UI Preview */}
        <div className="lg:col-span-5 flex flex-col items-center space-y-3">
          <div className="text-xs font-medium text-[#AFC2B2]">
            Pratinjau Interaktif {platform === 'android' ? 'Android' : 'iOS'} · Ketuk tab bawah ponsel
          </div>

          <div
            className={`w-full max-w-[350px] bg-gradient-to-b from-[#3B5954] via-[#26433E] to-[#172E2A] border-[3px] border-white/30 shadow-[0_28px_60px_rgba(0,0,0,0.55)] overflow-hidden flex flex-col relative ${
              platform === 'ios' ? 'rounded-[42px]' : 'rounded-[30px]'
            }`}
          >
            <div
              className="w-44 h-44 rounded-full bg-[#B9CFC8]/25 blur-3xl absolute -top-10 -right-10 pointer-events-none"
              aria-hidden="true"
            />

            {platform === 'ios' ? (
              <div className="px-6 pt-3 pb-2 flex items-center justify-between text-[11px] font-semibold text-[#F2F6EE] relative z-10">
                <span className="font-mono tabular-nums">9:41</span>
                <div className="w-24 h-5 bg-black rounded-full border border-white/10" aria-hidden="true" />
                <span className="font-mono text-[10px] text-[#CFE0BE]">5G · 100%</span>
              </div>
            ) : (
              <div className="px-5 pt-2.5 pb-1.5 flex items-center justify-between text-[11px] font-medium text-[#F2F6EE] relative z-10">
                <span className="font-mono tabular-nums">9:41</span>
                <div className="w-3 h-3 rounded-full bg-black border border-white/15" aria-hidden="true" />
                <span className="font-mono text-[10px] text-[#CFE0BE]">LTE · 98%</span>
              </div>
            )}

            <div className="p-4 flex-1 min-h-[410px] flex flex-col justify-between relative z-10">
              {previewScreen === 'welcome' && (
                <div className="glass-panel rounded-3xl p-6 my-auto text-center space-y-4 animate-glass-enter">
                  <img
                    src="/assets/aistudio/Ikon_SkripsiKu__Topi_Wisuda_dan_Buku_bdbd8e32.png"
                    alt="Ikon SkripsiKu"
                    className="w-16 h-16 rounded-2xl mx-auto border border-white/20 shadow-lg object-cover"
                  />
                  <div className="space-y-1">
                    <div className="text-[10px] tracking-[0.22em] uppercase text-[#CFE0BE]">
                      Welcome to
                    </div>
                    <div className="font-serif text-4xl font-semibold text-[#F2F6EE]">
                      SkripsiKu
                    </div>
                    <div className="text-xs text-[#D6E3D2]">Tulis Karya Ilmiah Tenang</div>
                  </div>
                  <div className="text-[11px] text-[#AFC2B2] space-y-0.5 leading-relaxed">
                    <p>Bab terstruktur.</p>
                    <p>Pustaka tervalidasi.</p>
                    <p>Siap ekspor Word.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPreviewScreen('editor')}
                    className="btn-sage w-full py-2.5 px-4 rounded-full text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <span>Mulai Sekarang</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {previewScreen === 'editor' && (
                <div className="space-y-3 animate-glass-enter">
                  <div className="flex items-center justify-between">
                    <span className="font-serif text-lg font-semibold text-[#F2F6EE]">SkripsiKu</span>
                    <span className="text-[10px] text-[#CFE0BE]">
                      {platform === 'ios' ? 'iOS Mode' : 'Android Mode'}
                    </span>
                  </div>

                  <div className="glass-panel rounded-2xl p-3.5 space-y-1.5">
                    <div className="text-[10px] uppercase tracking-wider text-[#CFE0BE]">
                      {activeThesis?.docType === 'makalah'
                        ? 'Makalah Aktif'
                        : activeThesis?.docType === 'jurnal'
                        ? 'Artikel Jurnal Aktif'
                        : 'Skripsi Aktif'}
                    </div>
                    <div className="font-serif text-base font-semibold text-[#F2F6EE] line-clamp-2 leading-snug">
                      {activeThesis?.title || 'Analisis Sistem Informasi Akademik Berbasis AI'}
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-[#AFC2B2]">
                      {totalWords > 0 ? `${totalWords.toLocaleString('id-ID')} kata` : '4.280 kata'} · Siap Edit
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    {(activeThesis?.docType === 'makalah'
                      ? [
                          { label: 'Kata Pengantar', words: chapters.kata_pengantar?.wordCount ?? 120 },
                          { label: 'Bab I', words: chapters.bab1?.wordCount ?? 240 },
                          { label: 'Bab II', words: chapters.bab2?.wordCount ?? 450 },
                          { label: 'Bab III', words: chapters.bab5?.wordCount ?? 180 },
                        ]
                      : [
                          { label: 'Abstrak', words: chapters.abstrak?.wordCount ?? 240 },
                          { label: 'Bab I', words: chapters.bab1?.wordCount ?? 1120 },
                          { label: 'Bab II', words: chapters.bab2?.wordCount ?? 1850 },
                          { label: 'Bab III', words: chapters.bab3?.wordCount ?? 1070 },
                        ]
                    ).map((ch) => (
                      <div key={ch.label} className="glass-subpanel rounded-2xl p-3 space-y-0.5">
                        <div className="text-xs font-semibold text-[#F2F6EE]">{ch.label}</div>
                        <div className="text-[11px] font-mono tabular-nums text-[#CFE0BE]">
                          {ch.words} kata
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {previewScreen === 'parafrase' && (
                <div className="space-y-3 animate-glass-enter">
                  <div className="glass-panel rounded-3xl p-4 space-y-3">
                    <div className="font-serif text-xl font-semibold text-[#F2F6EE]">
                      Parafrase Anti-Plagiasi
                    </div>
                    <div className="text-[11px] text-[#AFC2B2] leading-relaxed">
                      Restrukturisasi kalimat ke Bahasa Indonesia baku (EYD V) sambil menjaga sitasi.
                    </div>
                    <div className="grid grid-cols-4 gap-1.5 pt-2 border-t border-white/10 text-center">
                      {[
                        { k: 'Gaya', v: 'EYD V' },
                        { k: 'Sitasi', v: 'Utuh' },
                        { k: 'Skor', v: '~68%' },
                        { k: 'Mode', v: 'Aman' },
                      ].map((stat) => (
                        <div key={stat.k} className="glass-subpanel rounded-xl py-2 px-1">
                          <div className="text-[9px] text-[#89A08E]">{stat.k}</div>
                          <div className="text-[10px] font-semibold text-[#CFE0BE] mt-0.5">
                            {stat.v}
                          </div>
                        </div>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => setPreviewScreen('ekspor')}
                      className="btn-sage w-full py-2.5 rounded-full text-xs cursor-pointer"
                    >
                      Sisipkan ke Naskah
                    </button>
                  </div>
                </div>
              )}

              {previewScreen === 'ekspor' && (
                <div className="space-y-3 animate-glass-enter">
                  <div className="glass-panel rounded-3xl p-4 space-y-3">
                    <div className="font-serif text-xl font-semibold text-[#F2F6EE]">
                      Ringkasan Ekspor Word
                    </div>
                    <div className="space-y-2 text-xs">
                      <div className="flex justify-between text-[#AFC2B2]">
                        <span>Format Kertas</span>
                        <span className="font-mono text-[#F2F6EE]">A4 · 4-4-3-3 cm</span>
                      </div>
                      <div className="flex justify-between text-[#AFC2B2]">
                        <span>Catatan Kaki</span>
                        <span className="text-[#CFE0BE]">Native Footnote</span>
                      </div>
                      <div className="flex justify-between pt-2 border-t border-white/10 font-semibold text-[#F2F6EE]">
                        <span>Output</span>
                        <span>Siap Unduh .docx</span>
                      </div>
                    </div>
                    <div className="btn-sage w-full py-2.5 rounded-full text-xs text-center flex items-center justify-center gap-1.5">
                      <FileDown className="w-3.5 h-3.5" />
                      <span>Unduh Naskah .docx</span>
                    </div>
                  </div>
                </div>
              )}

              {/* Signature White & Deep-Teal Floating Pill Dock inside Mockup */}
              <div className="floating-nav-pill rounded-full p-1 flex items-center justify-between gap-1 mt-4">
                {[
                  { id: 'welcome' as const, label: 'Welcome', Icon: Sparkles },
                  { id: 'editor' as const, label: 'Bab', Icon: BookOpen },
                  { id: 'parafrase' as const, label: 'Parafrase', Icon: Search },
                  { id: 'ekspor' as const, label: 'Ekspor', Icon: FileDown },
                ].map((tab) => {
                  const Icon = tab.Icon;
                  const active = previewScreen === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setPreviewScreen(tab.id)}
                      className={`flex items-center justify-center gap-1 py-1.5 rounded-full cursor-pointer transition-all duration-150 ${
                        active
                          ? 'bg-[#0D2E2A] text-white px-3 font-semibold flex-1'
                          : 'text-[#133A35] w-9'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      {active && <span className="text-[10px] truncate">{tab.label}</span>}
                    </button>
                  );
                })}
              </div>
            </div>

            {platform === 'ios' && (
              <div className="pb-2.5 pt-1 flex justify-center relative z-10">
                <div className="w-28 h-1 rounded-full bg-white/70" aria-hidden="true" />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
