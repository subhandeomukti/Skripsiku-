import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  PlusSquare,
  QrCode,
  Share,
  Smartphone,
  X,
} from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'sage' | 'glass';
  className?: string;
  label?: string;
}

export function PWAInstallButton({
  variant = 'glass',
  className = '',
  label,
}: PWAInstallButtonProps) {
  const {
    isInstallable,
    isInstalled,
    isIOS,
    isAndroid,
    isInAppBrowser,
    isInIframe,
    appUrl,
    chromeIntentUrl,
    install,
  } = usePWAInstall();
  const [showMenu, setShowMenu] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [copied, setCopied] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  const autoInstallUrl = `${appUrl || (typeof window !== 'undefined' ? window.location.origin : '')}/?autoinstall=1`;

  useEffect(() => {
    if (!showMenu || !autoInstallUrl) return;
    let cancelled = false;
    void QRCode.toDataURL(autoInstallUrl, {
      width: 148,
      margin: 1,
      color: { dark: '#0F1E15', light: '#F2F6EE' },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        // Ignore optional QR failure
      });
    return () => {
      cancelled = true;
    };
  }, [showMenu, autoInstallUrl]);

  if (isInstalled) {
    return null;
  }

  const buttonStyle =
    variant === 'sage'
      ? 'btn-sage inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full text-xs sm:text-sm cursor-pointer min-h-[44px]'
      : 'btn-glass inline-flex items-center justify-center gap-2 px-4 py-2 rounded-full text-xs font-medium cursor-pointer min-h-[40px]';

  const handleTrigger = async () => {
    setInstalling(true);
    try {
      // Immediately fire Chrome / Edge native 1-tap WebAPK install prompt if ready
      const ok = await install();
      if (ok) return;
    } finally {
      setInstalling(false);
    }
    // Fallback dialog (e.g. iOS Safari, WhatsApp/Telegram in-app browser, or desktop preview iframe)
    setShowMenu(true);
  };

  const handleCopyOrShare = async () => {
    const shareUrl = autoInstallUrl;
    try {
      if (navigator.share) {
        await navigator.share({
          title: 'SkripsiKu — Pasang Aplikasi Android & iOS',
          text: 'Buka tautan ini untuk memasang aplikasi SkripsiKu langsung ke layar utama Android atau iPhone:',
          url: shareUrl,
        });
        return;
      }
    } catch {
      // Fallback to clipboard copy
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2400);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleTrigger()}
        disabled={installing}
        className={`${buttonStyle} ${className} disabled:opacity-70`}
      >
        <Download className="w-4 h-4 text-current shrink-0" />
        <span>
          {installing
            ? 'Menyiapkan...'
            : label || (isInstallable ? 'Pasang Aplikasi (1 Ketuk)' : 'Pasang Aplikasi Langsung')}
        </span>
      </button>

      {showMenu && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Pasang Aplikasi Otomatis Android dan iOS"
        >
          <div className="glass-panel w-full max-w-lg rounded-3xl p-5 sm:p-6 space-y-4 animate-glass-enter max-h-[90dvh] overflow-y-auto">
            {/* Header with Custom Icon */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3.5">
                <img
                  src="/pwa-192x192.png"
                  alt="Ikon Aplikasi SkripsiKu"
                  className="w-14 h-14 rounded-2xl border border-white/25 shadow-lg object-cover shrink-0"
                />
                <div>
                  <h3 className="font-serif text-xl sm:text-2xl font-semibold text-[#F2F6EE]">
                    Pasang SkripsiKu Langsung
                  </h3>
                  <p className="text-xs text-[#AFC2B2]">
                    Sekali ketuk langsung terpasang di Android &amp; iPhone
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowMenu(false)}
                className="p-2 rounded-full glass-subpanel text-[#AFC2B2] hover:text-[#F2F6EE] cursor-pointer"
                aria-label="Tutup menu pasang aplikasi"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isInAppBrowser && isAndroid && (
              <div className="p-3.5 rounded-2xl bg-[#A8E879]/15 border border-[#A8E879]/40 text-xs text-[#F2F6EE] space-y-2.5">
                <p className="leading-relaxed">
                  Link dibuka lewat browser internal (WhatsApp / Telegram / IG). Ketuk tombol di bawah untuk langsung memasang di Google Chrome:
                </p>
                <a
                  href={chromeIntentUrl}
                  className="btn-sage w-full py-2.5 px-4 rounded-full text-xs inline-flex items-center justify-center gap-2 min-h-[42px]"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Buka &amp; Pasang di Chrome Android</span>
                </a>
              </div>
            )}

            {isInIframe && !isInAppBrowser && (
              <div className="p-3.5 rounded-2xl bg-[#CFE0BE]/12 border border-[#CFE0BE]/30 text-xs text-[#EBF2E6] leading-relaxed">
                Anda sedang melihat di jendela pratinjau. Buka langsung di browser penuh agar pop-up instalasi 1-ketuk muncul otomatis.
              </div>
            )}

            {/* Unified Android & iOS Direct Install Cards */}
            <div className="grid sm:grid-cols-2 gap-3">
              {/* ANDROID CARD */}
              <div
                className={`glass-subpanel rounded-2xl p-4 space-y-3 border ${
                  isAndroid ? 'border-[#A8E879]/60 bg-[#A8E879]/8' : 'border-white/10'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Smartphone className="w-4 h-4 text-[#A8E879]" />
                    <span className="text-sm font-bold text-[#F2F6EE]">Android</span>
                  </div>
                  <span className="text-[10px] font-mono text-[#CFE0BE]">Auto WebAPK</span>
                </div>

                <p className="text-xs text-[#AFC2B2] leading-relaxed">
                  Langsung pasang sebagai aplikasi mandiri lengkap dengan ikon SkripsiKu.
                </p>

                {isInstallable ? (
                  <button
                    type="button"
                    onClick={() => void install()}
                    className="btn-sage w-full py-2.5 px-3 rounded-full text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer min-h-[42px]"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Pasang Sekarang (1 Ketuk)</span>
                  </button>
                ) : isAndroid && isInAppBrowser ? (
                  <a
                    href={chromeIntentUrl}
                    className="btn-sage w-full py-2.5 px-3 rounded-full text-xs inline-flex items-center justify-center gap-1.5 min-h-[42px]"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Lanjut ke Chrome Android</span>
                  </a>
                ) : isInIframe ? (
                  <a
                    href={autoInstallUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-sage w-full py-2.5 px-3 rounded-full text-xs inline-flex items-center justify-center gap-1.5 min-h-[42px]"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Buka untuk Pasang Otomatis</span>
                  </a>
                ) : (
                  <div className="text-[11px] text-[#D6E3D2] bg-white/5 rounded-xl p-2.5 leading-relaxed">
                    Jika pop-up belum muncul otomatis, ketuk menu <strong className="text-[#F2F6EE]">⋮ &gt; Install app</strong> di Chrome.
                  </div>
                )}
              </div>

              {/* IOS / IPHONE CARD */}
              <div
                className={`glass-subpanel rounded-2xl p-4 space-y-3 border ${
                  isIOS ? 'border-[#A8E879]/60 bg-[#A8E879]/8' : 'border-white/10'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Share className="w-4 h-4 text-[#CFE0BE]" />
                    <span className="text-sm font-bold text-[#F2F6EE]">iPhone / iPad</span>
                  </div>
                  <span className="text-[10px] font-mono text-[#CFE0BE]">iOS Safari</span>
                </div>

                <p className="text-xs text-[#AFC2B2] leading-relaxed">
                  Langsung pasang ke Home Screen iPhone dengan ikon resmi.
                </p>

                {isInIframe ? (
                  <a
                    href={autoInstallUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-glass w-full py-2.5 px-3 rounded-full text-xs font-semibold inline-flex items-center justify-center gap-1.5 min-h-[42px]"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-[#CFE0BE]" />
                    <span>Buka di Safari iPhone</span>
                  </a>
                ) : (
                  <div className="text-[11px] text-[#D6E3D2] bg-white/5 rounded-xl p-2.5 leading-relaxed space-y-1">
                    <div className="flex items-center gap-1.5">
                      <Share className="w-3 h-3 text-[#CFE0BE] shrink-0" />
                      <span>1. Ketuk Share di Safari</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <PlusSquare className="w-3 h-3 text-[#CFE0BE] shrink-0" />
                      <span>2. Pilih Add to Home Screen</span>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* QR Code Direct Phone Scan Bar */}
            {qrDataUrl && (
              <div className="glass-subpanel rounded-2xl p-3.5 flex items-center gap-3.5 border border-white/10">
                <img
                  src={qrDataUrl}
                  alt="QR Code Pasang SkripsiKu di Android & iPhone"
                  className="w-20 h-20 rounded-xl border border-white/20 shrink-0 bg-[#F2F6EE] p-1"
                />
                <div className="space-y-1 text-xs">
                  <div className="font-semibold text-[#F2F6EE] flex items-center gap-1.5">
                    <QrCode className="w-3.5 h-3.5 text-[#A8E879]" />
                    <span>Scan Kamera HP (Android &amp; iPhone)</span>
                  </div>
                  <p className="text-[11px] text-[#AFC2B2] leading-relaxed">
                    Bagikan QR atau tautan di bawah kepada mahasiswa agar bisa langsung pasang tanpa ribet.
                  </p>
                </div>
              </div>
            )}

            {/* Bottom Share / Copy Link Bar for sending directly to user's Android/iPhone */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10">
              <button
                type="button"
                onClick={() => void handleCopyOrShare()}
                className="btn-glass flex-1 py-2.5 px-4 rounded-full text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer min-h-[42px]"
              >
                {copied ? (
                  <Check className="w-3.5 h-3.5 text-[#A8E879]" />
                ) : (
                  <Copy className="w-3.5 h-3.5 text-[#CFE0BE]" />
                )}
                <span>{copied ? 'Link Tersalin! Siap Dikirim' : 'Kirim / Salin Link ke Mahasiswa'}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowMenu(false)}
                className="px-4 py-2.5 rounded-full text-xs text-[#AFC2B2] hover:text-[#F2F6EE] cursor-pointer min-h-[42px]"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function AutoInstallBanner() {
  const {
    isInstallable,
    isInstalled,
    isIOS,
    isAndroid,
    isInAppBrowser,
    autoInstallRequested,
    bannerDismissed,
    chromeIntentUrl,
    install,
    dismissAutoInstall,
  } = usePWAInstall();
  const [showIosSheet, setShowIosSheet] = useState(false);

  if (isInstalled || bannerDismissed) {
    return null;
  }

  // Show immediately whenever native 1-tap install is ready OR student opened an ?autoinstall=1 link
  const shouldShowBanner =
    isInstallable || (autoInstallRequested && (isIOS || (isAndroid && isInAppBrowser)));

  if (!shouldShowBanner) {
    return null;
  }

  return (
    <>
      <div className="fixed bottom-20 md:bottom-5 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-1.5rem)] max-w-md glass-panel rounded-2xl p-3 border border-[#A8E879]/55 shadow-2xl flex items-center justify-between gap-3 animate-glass-enter">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src="/pwa-192x192.png"
            alt="Ikon SkripsiKu"
            className="w-10 h-10 rounded-xl border border-white/20 shrink-0 object-cover"
          />
          <div className="min-w-0">
            <div className="text-xs font-bold text-[#F2F6EE] truncate">Pasang SkripsiKu di HP</div>
            <div className="text-[11px] text-[#AFC2B2] truncate">
              {isInstallable
                ? '1 ketuk langsung terpasang otomatis'
                : isAndroid && isInAppBrowser
                ? 'Buka di Chrome untuk pasang 1 ketuk'
                : 'Simpan ke Home Screen iPhone'}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {isInstallable ? (
            <button
              type="button"
              onClick={() => void install()}
              className="btn-sage px-4 py-2 rounded-full text-xs cursor-pointer whitespace-nowrap"
            >
              Pasang
            </button>
          ) : isAndroid && isInAppBrowser ? (
            <a
              href={chromeIntentUrl}
              className="btn-sage px-3.5 py-2 rounded-full text-xs inline-flex items-center gap-1 whitespace-nowrap"
            >
              <span>Buka Chrome</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          ) : (
            <button
              type="button"
              onClick={() => setShowIosSheet(true)}
              className="btn-sage px-4 py-2 rounded-full text-xs cursor-pointer whitespace-nowrap"
            >
              Pasang iOS
            </button>
          )}
          <button
            type="button"
            onClick={dismissAutoInstall}
            aria-label="Tutup banner pasang"
            className="p-1.5 rounded-full text-[#AFC2B2] hover:text-[#F2F6EE] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {showIosSheet && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="glass-panel w-full max-w-sm rounded-3xl p-5 space-y-3 animate-glass-enter">
            <div className="flex items-center justify-between">
              <div className="font-serif text-lg font-semibold text-[#F2F6EE]">
                Pasang di iPhone / iPad
              </div>
              <button
                type="button"
                onClick={() => setShowIosSheet(false)}
                className="p-1.5 rounded-full glass-subpanel text-[#AFC2B2] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-xs text-[#D6E3D2] space-y-2">
              <div className="flex items-center gap-2">
                <Share className="w-4 h-4 text-[#A8E879] shrink-0" />
                <span>
                  1. Ketuk ikon <strong className="text-[#F2F6EE]">Bagikan (Share)</strong> di Safari
                </span>
              </div>
              <div className="flex items-center gap-2">
                <PlusSquare className="w-4 h-4 text-[#A8E879] shrink-0" />
                <span>
                  2. Pilih <strong className="text-[#F2F6EE]">Tambah ke Layar Utama</strong>
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowIosSheet(false)}
              className="btn-sage w-full py-2.5 rounded-full text-xs cursor-pointer"
            >
              Mengerti
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed bottom-20 md:bottom-4 left-4 z-50 flex items-center gap-2 rounded-full bg-amber-500/95 px-3.5 py-2 text-xs font-semibold text-[#0E1E14] shadow-lg backdrop-blur-md">
      <span className="h-2 w-2 rounded-full bg-[#0E1E14] animate-pulse" />
      <span>Mode Offline — Data tersimpan tetap dapat dibuka</span>
    </div>
  );
}
