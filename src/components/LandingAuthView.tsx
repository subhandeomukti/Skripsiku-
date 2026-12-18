import { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  ChevronRight,
  FileText,
  GraduationCap,
  Library,
  Sparkles,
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
    headline: 'Solusi Cerdas untuk Skripsi, Jurnal dan Makalah',
    sparkleLine1: 'Belajar lebih mudah,',
    sparkleLine2: 'Tugas lebih cepat selesai!',
  },
  {
    headline: 'Pedoman Template Kampus & Referensi SINTA Terverifikasi',
    sparkleLine1: 'Format margin & sitasi rapi,',
    sparkleLine2: 'Bebas eror daftar pustaka!',
  },
  {
    headline: 'Parafrase AI Anti-Plagiasi & Ekspor Word Otomatis',
    sparkleLine1: 'Tersedia di Web, Android & iOS,',
    sparkleLine2: 'Siap temani hingga lulus!',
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
    <div className="max-w-lg mx-auto px-4 sm:px-6 py-5 sm:py-9 flex flex-col items-center justify-center min-h-[calc(100dvh-9rem)]">
      {/* Full Glassmorphism Welcome Card matching Image 2 */}
      <section className="w-full glass-panel rounded-[32px] relative overflow-hidden shadow-2xl animate-glass-enter border border-[#CFE0BE]/20">
        {/* Top Hero Artwork Backdrop */}
        <div className="relative h-[265px] sm:h-[300px] overflow-hidden select-none">
          <img
            src="/assets/aistudio/Ikon_Aplikasi_SkripsiKu_Akademik_dfce2169.png"
            alt="Ilustrasi Mahasiswa SkripsiKu"
            className="w-full h-full object-cover object-top scale-105"
          />

          {/* Smooth Botanical Vignette blending portrait into dark emerald glass */}
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg, rgba(15,30,21,0.18) 0%, rgba(15,30,21,0.12) 42%, rgba(15,30,21,0.86) 78%, rgba(15,30,21,0.98) 100%)',
            }}
          />

          {/* Top-right Lewati > pill button */}
          <button
            type="button"
            onClick={onSkipToDashboard}
            className="absolute top-4 right-4 z-20 inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-[#0F1E15]/65 backdrop-blur-md border border-white/20 text-xs font-medium text-[#F2F6EE] hover:bg-[#0F1E15]/85 transition-colors cursor-pointer min-h-[34px]"
          >
            <span>Lewati</span>
            <ChevronRight className="w-3.5 h-3.5 text-[#CFE0BE]" />
          </button>

          {/* Subtle floating glass badge accents */}
          <div
            className="absolute top-12 left-5 w-10 h-10 rounded-xl bg-[#1A3122]/65 backdrop-blur-md border border-[#CFE0BE]/30 flex items-center justify-center text-[#CFE0BE] animate-subtle-float pointer-events-none"
            aria-hidden="true"
          >
            <FileText className="w-5 h-5" />
          </div>
          <div
            className="absolute top-16 right-6 w-10 h-10 rounded-xl bg-[#1A3122]/65 backdrop-blur-md border border-[#CFE0BE]/30 flex items-center justify-center text-[#CFE0BE] animate-subtle-float pointer-events-none"
            style={{ animationDelay: '-2.2s' }}
            aria-hidden="true"
          >
            <GraduationCap className="w-5 h-5" />
          </div>
        </div>

        {/* Overlapping Frosted Content Area */}
        <div className="relative z-10 -mt-14 px-5 sm:px-7 pb-7 space-y-5 text-center">
          {/* Open-book + Pen Nib Brand Emblem + SkripsiKu Wordmark */}
          <div className="flex flex-col items-center space-y-1.5">
            <div className="w-16 h-12 flex items-center justify-center text-[#F2F6EE] drop-shadow-lg animate-subtle-float">
              <svg viewBox="0 0 80 56" className="w-16 h-12" fill="none" aria-hidden="true">
                <path
                  d="M40 48C31 41 18 39 7 42V18C18 15 31 18 40 27C49 18 62 15 73 18V42C62 39 49 41 40 48Z"
                  fill="rgba(242,246,238,0.18)"
                  stroke="#F2F6EE"
                  strokeWidth="2.4"
                  strokeLinejoin="round"
                />
                <path
                  d="M40 46V26M40 4L47 16L40 25L33 16L40 4Z"
                  stroke="#A8E879"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  fill="rgba(168,232,121,0.22)"
                />
                <circle cx="40" cy="14" r="1.8" fill="#F2F6EE" />
              </svg>
            </div>

            <h1 className="text-4xl sm:text-[42px] font-extrabold italic tracking-tight leading-none">
              <span className="text-[#F2F6EE]">Skripsi</span>
              <span className="text-[#A8E879]">Ku</span>
            </h1>

            {/* Subtle curved sage accent line */}
            <svg viewBox="0 0 180 12" className="w-40 h-2.5 text-[#A8E879]" fill="none" aria-hidden="true">
              <path
                d="M8 9C58 2 122 2 172 9"
                stroke="currentColor"
                strokeWidth="3"
                strokeLinecap="round"
              />
            </svg>
          </div>

          {/* Tagline */}
          <p
            key={`headline-${slideIndex}`}
            className="text-sm sm:text-base font-medium text-[#EBF2E6] max-w-[280px] mx-auto leading-snug animate-glass-enter"
          >
            {activeSlide.headline}
          </p>

          {/* 4-Column Glass Category Tray (Makalah, Jurnal, Skripsi, Referensi) */}
          <div className="glass-subpanel rounded-2xl p-2.5 sm:p-3 grid grid-cols-4 gap-2 border border-white/15">
            {[
              {
                label: 'Makalah',
                Icon: FileText,
                onClick: () => onNavigateTab('editor'),
              },
              {
                label: 'Jurnal',
                Icon: BookOpen,
                onClick: () => onNavigateTab('journals'),
              },
              {
                label: 'Skripsi',
                Icon: GraduationCap,
                onClick: () => onNavigateTab('editor'),
              },
              {
                label: 'Referensi',
                Icon: Library,
                onClick: () => onNavigateTab('journals'),
              },
            ].map((item) => {
              const Icon = item.Icon;
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={item.onClick}
                  className="rounded-xl py-2.5 px-1.5 bg-white/5 hover:bg-white/12 border border-white/10 flex flex-col items-center justify-center gap-1.5 transition-all active:scale-95 cursor-pointer"
                >
                  <Icon className="w-5 h-5 text-[#CFE0BE]" />
                  <span className="text-[11px] font-medium text-[#F2F6EE]">{item.label}</span>
                </button>
              );
            })}
          </div>

          {/* Sparkle Secondary Tagline */}
          <div
            key={`sparkle-${slideIndex}`}
            className="flex items-start justify-center gap-2 text-xs sm:text-sm text-[#D6E3D2] animate-glass-enter"
          >
            <Sparkles className="w-4 h-4 text-[#A8E879] shrink-0 mt-0.5" />
            <div className="leading-snug">
              <p>{activeSlide.sparkleLine1}</p>
              <p className="font-medium text-[#F2F6EE]">{activeSlide.sparkleLine2}</p>
            </div>
          </div>

          {authError && (
            <div className="p-3 rounded-xl border border-red-400/30 bg-red-950/60 text-xs text-red-200 text-left">
              {authError}
            </div>
          )}

          {/* Primary Glowing Pill CTA: Mulai Sekarang -> */}
          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              onClick={handlePrimaryCta}
              disabled={signingIn}
              className="btn-sage w-full py-3.5 px-6 rounded-full inline-flex items-center justify-center gap-2.5 text-sm sm:text-base font-bold disabled:opacity-60 cursor-pointer min-h-[50px]"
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

            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={onSkipToDashboard}
                className="text-xs text-[#AFC2B2] hover:text-[#CFE0BE] underline-offset-2 hover:underline cursor-pointer"
              >
                Jelajahi Dashboard dulu
              </button>
              <span aria-hidden="true" className="text-white/20">
                ·
              </span>
              <PWAInstallButton variant="glass" className="px-3.5 py-1.5 text-[11px] min-h-[32px]" />
            </div>
          </div>

          {/* 3 Interactive Carousel Dots */}
          <div className="flex items-center justify-center gap-2 pt-1">
            {WELCOME_SLIDES.map((s, idx) => (
              <button
                key={s.headline}
                type="button"
                onClick={() => setSlideIndex(idx)}
                aria-label={`Slide sambutan ${idx + 1}`}
                className={`h-2 rounded-full transition-all duration-300 cursor-pointer ${
                  idx === slideIndex ? 'w-5 bg-[#A8E879]' : 'w-2 bg-white/25 hover:bg-white/45'
                }`}
              />
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
