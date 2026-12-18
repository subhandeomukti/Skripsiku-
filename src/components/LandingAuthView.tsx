import { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  ChevronRight,
  FileText,
  GraduationCap,
  Library,
} from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';

interface LandingAuthViewProps {
  isAuthenticated: boolean;
  onSignIn: () => void;
  signingIn: boolean;
  authError: string | null;
  onSkipToDashboard: () => void;
  onNavigateTab: (tab: 'dashboard' | 'editor' | 'templates' | 'journals' | 'diagrams' | 'apk') => void;
}

const WELCOME_SLIDES = [
  {
    headline: 'Solusi Cerdas untuk Skripsi, Jurnal, dan Makalah',
    detail: 'Susun naskah terstruktur dengan referensi SINTA terverifikasi, kutipan lengkap, dan ekspor Word otomatis.',
  },
  {
    headline: 'Makalah Otomatis Tanpa Abstrak & Logo Cover Sendiri',
    detail: 'Lengkapi Bab I hingga Penelitian Terdahulu, standar A4 margin 4-3-3-3 cm, serta unggah logo kampus Anda.',
  },
  {
    headline: 'Jurnal Mengikuti Template Asli & Siap Pasang di HP',
    detail: 'Unggah template .docx kampus atau penerbit agar font, ukuran, spasi, dan tata letak kolom tetap terjaga.',
  },
];

export function LandingAuthView({
  isAuthenticated,
  onSignIn,
  signingIn,
  authError,
  onSkipToDashboard,
  onNavigateTab,
}: LandingAuthViewProps) {
  const [slideIndex, setSlideIndex] = useState(0);
  const activeSlide = WELCOME_SLIDES[slideIndex];

  const handlePrimaryCta = () => {
    if (isAuthenticated) {
      onSkipToDashboard();
      return;
    }
    onSignIn();
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-10 min-h-[calc(100dvh-9rem)] flex items-center">
      <div className="w-full grid lg:grid-cols-12 gap-6 items-stretch animate-glass-enter">
        {/* Left / Primary Frosted Identity Card matching Reference Image 1 */}
        <section className="lg:col-span-7 glass-panel rounded-[32px] p-6 sm:p-8 flex flex-col justify-between gap-6 relative overflow-hidden">
          {/* Top Bar inside Welcome Card */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <img
                src="/assets/aistudio/Ikon_SkripsiKu__Topi_Wisuda_dan_Buku_bdbd8e32.png"
                alt="Ikon Aplikasi SkripsiKu"
                className="w-12 h-12 rounded-2xl border border-white/25 shadow-lg object-cover shrink-0"
              />
              <div>
                <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight leading-none">
                  SkripsiKu
                </h1>
                <p className="text-xs text-[#C1D4CE] mt-1">
                  Workspace Penulisan Skripsi, Makalah &amp; Jurnal
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onSkipToDashboard}
              className="inline-flex items-center gap-1 px-3.5 py-2 rounded-full bg-white/12 border border-white/25 text-xs font-medium text-white hover:bg-white/20 transition-colors cursor-pointer min-h-[40px] whitespace-nowrap"
            >
              <span>Lewati</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Center Headline + Carousel Controls */}
          <div className="space-y-4">
            <div key={`headline-${slideIndex}`} className="space-y-2.5 animate-glass-enter">
              <h2 className="text-2xl sm:text-4xl font-bold text-white leading-tight [text-wrap:balance]">
                {activeSlide.headline}
              </h2>
              <p className="text-sm sm:text-base text-[#D3E2DD] leading-relaxed max-w-xl">
                {activeSlide.detail}
              </p>
            </div>

            <div className="flex items-center gap-2 pt-1">
              {WELCOME_SLIDES.map((s, idx) => (
                <button
                  key={s.headline}
                  type="button"
                  onClick={() => setSlideIndex(idx)}
                  aria-label={`Slide sambutan ${idx + 1}`}
                  className={`h-2 rounded-full transition-all duration-300 cursor-pointer ${
                    idx === slideIndex ? 'w-7 bg-white' : 'w-2 bg-white/30 hover:bg-white/55'
                  }`}
                />
              ))}
            </div>
          </div>

          {/* 4 Light Frosted Quick Tiles matching Reference Image 1 */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {[
              { label: 'Makalah', desc: 'Bab I–III A4', Icon: FileText, tab: 'editor' as const },
              { label: 'Jurnal', desc: 'Template .docx', Icon: BookOpen, tab: 'journals' as const },
              { label: 'Skripsi', desc: 'Abstrak–Bab V', Icon: GraduationCap, tab: 'editor' as const },
              { label: 'Pustaka', desc: 'SINTA & DOI', Icon: Library, tab: 'journals' as const },
            ].map((item) => {
              const Icon = item.Icon;
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => onNavigateTab(item.tab)}
                  className="mist-card rounded-2xl p-3.5 text-left flex flex-col justify-between gap-2.5 transition-transform duration-150 hover:-translate-y-0.5 active:scale-[0.98] cursor-pointer min-h-[88px]"
                >
                  <div className="w-8 h-8 rounded-full bg-white/85 flex items-center justify-center text-[#0D2E2A] shadow-sm">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-[#0E2D29] leading-tight">{item.label}</div>
                    <div className="text-[11px] text-[#3F5E59] mt-0.5">{item.desc}</div>
                  </div>
                </button>
              );
            })}
          </div>

          {authError && (
            <div className="p-3 rounded-2xl border border-red-300/40 bg-red-950/65 text-xs text-red-100">
              {authError}
            </div>
          )}

          {/* Primary Actions */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={handlePrimaryCta}
              disabled={signingIn}
              className="btn-sage flex-1 sm:flex-initial py-3 px-6 rounded-full inline-flex items-center justify-center gap-2 text-sm font-bold disabled:opacity-60 cursor-pointer min-h-[48px] whitespace-nowrap"
            >
              <span>
                {signingIn
                  ? 'Menghubungkan Google...'
                  : isAuthenticated
                  ? 'Masuk ke Dashboard'
                  : 'Mulai Sekarang'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onSkipToDashboard}
              className="btn-glass px-5 py-3 rounded-full text-xs sm:text-sm font-medium cursor-pointer min-h-[48px] whitespace-nowrap"
            >
              Jelajahi Dashboard
            </button>

            <PWAInstallButton variant="glass" className="min-h-[48px]" />
          </div>
        </section>

        {/* Right / Frosted Preview Snapshot Column matching Screen 2 & Screen 3 aesthetic */}
        <aside className="lg:col-span-5 mist-card rounded-[32px] p-6 sm:p-7 flex flex-col justify-between gap-5">
          <div className="flex items-center gap-4">
            <img
              src="/assets/aistudio/Ikon_SkripsiKu__Topi_Wisuda_dan_Buku_bdbd8e32.png"
              alt="Logo Resmi SkripsiKu"
              className="w-16 h-16 rounded-2xl shadow-md object-cover shrink-0 border border-black/10"
            />
            <div>
              <div className="text-xs font-semibold text-[#3F5E59]">Standar Akademik Indonesia</div>
              <h3 className="text-xl font-bold text-[#0E2D29] leading-snug">
                Siap Pakai untuk Mahasiswa
              </h3>
              <p className="text-xs text-[#3F5E59] mt-0.5">
                Dapat dipasang langsung di Android &amp; iOS
              </p>
            </div>
          </div>

          {/* 3-Cell Summary Strip (like Screen 3 Age / Height / Weight boxes) */}
          <div className="grid grid-cols-3 gap-2.5 text-center">
            {[
              { label: 'Kertas Makalah', value: 'A4', sub: '4-3-3-3 cm' },
              { label: 'Indeks Riset', value: 'SINTA', sub: 'DOI Aktif' },
              { label: 'Ekspor File', value: '.docx', sub: 'Sesuai Template' },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-2xl bg-white/55 border border-white/75 p-3 space-y-0.5"
              >
                <div className="text-[11px] font-medium text-[#4A6863]">{stat.label}</div>
                <div className="text-base font-bold text-[#0E2D29] tabular-nums">{stat.value}</div>
                <div className="text-[10px] text-[#4A6863]">{stat.sub}</div>
              </div>
            ))}
          </div>

          {/* Frosted Interactive Path List Rows */}
          <div className="space-y-2.5">
            {[
              {
                title: 'Pencarian SINTA & Kutipan Langsung',
                desc: 'Lengkap tahun terbit, halaman & kota penerbit terverifikasi',
                tab: 'journals' as const,
              },
              {
                title: 'Unggah Template Jurnal & Logo Cover',
                desc: 'Mempertahankan font, spasi & tata letak dokumen asli',
                tab: 'templates' as const,
              },
              {
                title: 'Pasang SkripsiKu di Android & iPhone',
                desc: 'Instalasi 1 ketuk atau bagikan halaman HTML unduh',
                tab: 'apk' as const,
              },
            ].map((row) => (
              <button
                key={row.title}
                type="button"
                onClick={() => onNavigateTab(row.tab)}
                className="w-full rounded-2xl bg-white/60 hover:bg-white/85 border border-white/80 px-4 py-3 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer min-h-[56px]"
              >
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-bold text-[#0E2D29] truncate">
                    {row.title}
                  </div>
                  <div className="text-[11px] text-[#46635E] truncate mt-0.5">{row.desc}</div>
                </div>
                <span className="w-8 h-8 rounded-full bg-[#0D2E2A] text-white flex items-center justify-center shrink-0">
                  <ChevronRight className="w-4 h-4" />
                </span>
              </button>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
}
