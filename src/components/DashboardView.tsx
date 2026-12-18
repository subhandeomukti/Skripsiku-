import { useMemo, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Bot,
  FileCheck2,
  FileDown,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  Layers,
  Library,
  ListChecks,
  Quote,
  Search,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  X,
  Printer,
} from 'lucide-react';
import { getDocOrder, getTemplateById } from '../data/campusTemplates';
import type {
  CustomTemplateDoc,
  DocType,
  Thesis,
  ThesisChapter,
  ThesisReference,
} from '../types/thesis';
import { countWords, formatCitation } from '../utils/citationFormatter';

interface DashboardViewProps {
  userName?: string | null;
  isAuthenticated: boolean;
  activeThesis: Thesis | null;
  chapters: Record<string, ThesisChapter>;
  references: ThesisReference[];
  customTemplates: CustomTemplateDoc[];
  exportingDocx: boolean;
  onSignIn: () => void;
  onOpenWelcome: () => void;
  onOpenCreateModal: (docType?: DocType) => void;
  onOpenEditor: (studioTab?: 'paraphrase' | 'assist' | 'guideline') => void;
  onOpenTemplates: () => void;
  onOpenJournals: (subView?: 'search' | 'library', initialQuery?: string) => void;
  onOpenDiagrams: () => void;
  onOpenApk: () => void;
  onExportDocx: () => void;
}

const HERO_SLIDES = [
  {
    badge: 'AI',
    titleBefore: 'Buat Skripsi, Jurnal, dan Makalah lebih Mudah dengan ',
    description: 'Mulai dari ide, outline, penulisan, hingga cek plagiasi.',
    cta: 'Coba Sekarang',
    actionKey: 'assist' as const,
  },
  {
    badge: 'SINTA',
    titleBefore: 'Riset Referensi Global & Jurnal Terindeks ',
    description: 'Terhubung langsung ke OpenAlex, Crossref, dan audit daftar pustaka otomatis.',
    cta: 'Cari Jurnal',
    actionKey: 'journals' as const,
  },
  {
    badge: 'DOCX',
    titleBefore: 'Ekspor Rapi Mengikuti Format Kampus dalam Format ',
    description: 'Margin, spasi, catatan kaki asli, dan halaman sampul otomatis.',
    cta: 'Atur Template',
    actionKey: 'templates' as const,
  },
];

export function DashboardView({
  userName,
  isAuthenticated,
  activeThesis,
  chapters,
  references,
  customTemplates,
  exportingDocx,
  onSignIn,
  onOpenWelcome,
  onOpenCreateModal,
  onOpenEditor,
  onOpenTemplates,
  onOpenJournals,
  onOpenDiagrams,
  onOpenApk,
  onExportDocx,
}: DashboardViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [heroIndex, setHeroIndex] = useState(0);
  const [showAllTools, setShowAllTools] = useState(false);
  const [showPdfPreview, setShowPdfPreview] = useState(false);

  const activeSlide = HERO_SLIDES[heroIndex];

  const activeTemplate = useMemo(
    () => (activeThesis ? getTemplateById(activeThesis.templateId, customTemplates) : null),
    [activeThesis, customTemplates]
  );

  const totalWords = useMemo(() => {
    if (!activeThesis) return 0;
    const order = getDocOrder(activeThesis.docType || 'skripsi');
    return order.reduce((sum, key) => sum + countWords(chapters[key]?.content || ''), 0);
  }, [activeThesis, chapters]);

  const handleOpenMakalah = () => {
    if (!isAuthenticated) {
      onSignIn();
      return;
    }
    if (activeThesis?.docType === 'makalah') {
      onOpenEditor('assist');
    } else {
      onOpenCreateModal('makalah');
    }
  };

  const handleOpenJurnal = () => {
    if (!isAuthenticated) {
      onSignIn();
      return;
    }
    if (activeThesis?.docType === 'jurnal') {
      onOpenEditor('assist');
    } else {
      onOpenCreateModal('jurnal');
    }
  };

  const handleOpenSkripsi = () => {
    if (!isAuthenticated) {
      onSignIn();
      return;
    }
    if (activeThesis?.docType === 'skripsi') {
      onOpenEditor('assist');
    } else {
      onOpenCreateModal('skripsi');
    }
  };

  const handleHeroAction = () => {
    if (activeSlide.actionKey === 'assist') {
      if (isAuthenticated && !activeThesis) {
        onOpenCreateModal('skripsi');
      } else {
        onOpenEditor('assist');
      }
      return;
    }
    if (activeSlide.actionKey === 'journals') {
      onOpenJournals('search');
      return;
    }
    onOpenTemplates();
  };

  const handleExportPdfClick = () => {
    if (!isAuthenticated) {
      onSignIn();
      return;
    }
    if (!activeThesis) {
      onOpenCreateModal('skripsi');
      return;
    }
    setShowPdfPreview(true);
  };

  const handleExportWordClick = () => {
    if (!isAuthenticated) {
      onSignIn();
      return;
    }
    if (!activeThesis) {
      onOpenCreateModal('skripsi');
      return;
    }
    onExportDocx();
  };

  const searchableActions = useMemo(
    () => [
      {
        label: 'Buat Makalah Otomatis (Cover → Kata Pengantar → Daftar Isi → Bab I–III)',
        action: () => (!isAuthenticated ? onSignIn() : onOpenCreateModal('makalah')),
      },
      {
        label: 'Buat Artikel Jurnal Otomatis (Abstrak + Referensi SINTA & DOI)',
        action: () => (!isAuthenticated ? onSignIn() : onOpenCreateModal('jurnal')),
      },
      { label: 'Pencarian Jurnal Global & SINTA', action: () => onOpenJournals('search', searchQuery) },
      { label: 'Manajemen Bab Skripsi (Abstrak–Bab V)', action: handleOpenSkripsi },
      { label: 'Audit Daftar Pustaka Bebas Eror', action: () => onOpenJournals('library') },
      { label: 'AI Assistant Penulisan Bab', action: () => onOpenEditor('assist') },
      { label: 'Cek Plagiasi & Parafrase AI Anti-Plagiasi', action: () => onOpenEditor('paraphrase') },
      { label: 'Buat Outline & Diagram Berlapis (SVG)', action: onOpenDiagrams },
      { label: 'Pedoman & Unggah Template Kampus', action: onOpenTemplates },
      { label: 'Ekspor PDF Siap Cetak', action: handleExportPdfClick },
      { label: 'Ekspor Otomatis Word (.docx)', action: handleExportWordClick },
      { label: 'Pasang Aplikasi Android & iOS', action: onOpenApk },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [searchQuery, isAuthenticated, activeThesis]
  );

  const filteredSearch = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return searchableActions.filter((item) => item.label.toLowerCase().includes(q));
  }, [searchQuery, searchableActions]);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-7 space-y-6 animate-glass-enter">
      {/* Top Search & Filter Bar (matching Dashboard Image 1) */}
      <div className="relative flex items-center gap-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (filteredSearch.length > 0) {
              filteredSearch[0].action();
              setSearchQuery('');
            } else if (searchQuery.trim()) {
              onOpenJournals('search', searchQuery.trim());
            }
          }}
          className="relative flex-1"
        >
          <Search className="w-4 h-4 text-[#CFE0BE] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari fitur, materi, atau bantuan..."
            aria-label="Cari fitur, materi, atau bantuan"
            className="glass-input w-full pl-11 pr-10 py-3 rounded-full text-sm min-h-[46px]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Hapus pencarian"
              className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[#AFC2B2] hover:text-[#F2F6EE] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </form>

        <button
          type="button"
          onClick={onOpenTemplates}
          title="Pengaturan Pedoman & Template Kampus"
          aria-label="Pengaturan Pedoman & Template Kampus"
          className="glass-panel w-12 h-12 rounded-full flex items-center justify-center text-[#CFE0BE] hover:bg-white/10 transition-colors shrink-0 cursor-pointer"
        >
          <SlidersHorizontal className="w-4 h-4" />
        </button>

        {/* Live Search Results Dropdown */}
        {searchQuery.trim().length > 0 && (
          <div className="absolute left-0 right-14 top-14 z-30 glass-panel rounded-2xl p-2 space-y-1 shadow-2xl">
            {filteredSearch.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => {
                  item.action();
                  setSearchQuery('');
                }}
                className="w-full text-left px-3.5 py-2.5 rounded-xl text-xs sm:text-sm text-[#F2F6EE] hover:bg-white/10 flex items-center justify-between gap-2 cursor-pointer"
              >
                <span>{item.label}</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#CFE0BE] shrink-0" />
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                onOpenJournals('search', searchQuery.trim());
                setSearchQuery('');
              }}
              className="w-full text-left px-3.5 py-2.5 rounded-xl text-xs sm:text-sm text-[#CFE0BE] bg-white/5 hover:bg-white/10 flex items-center justify-between gap-2 cursor-pointer"
            >
              <span>Cari jurnal ilmiah untuk &ldquo;{searchQuery.trim()}&rdquo;</span>
              <Search className="w-3.5 h-3.5 shrink-0" />
            </button>
          </div>
        )}
      </div>

      {/* Hero AI Banner Card (matching Image 1 Hero Card) */}
      <section className="space-y-3">
        <div className="glass-panel rounded-[26px] relative overflow-hidden min-h-[210px] sm:min-h-[245px] flex items-center">
          {/* Mascot Artwork integrated seamlessly on right side */}
          <div className="absolute inset-y-0 right-0 w-[55%] sm:w-[46%] pointer-events-none select-none overflow-hidden">
            <img
              src="/assets/aistudio/Ikon_Aplikasi_SkripsiKu_Akademik_dfce2169.png"
              alt=""
              className="w-full h-full object-cover object-top opacity-85 sm:opacity-95 scale-110 translate-y-1"
            />
            <div
              className="absolute inset-0"
              style={{
                background:
                  'linear-gradient(90deg, rgba(19,36,26,0.98) 0%, rgba(19,36,26,0.72) 45%, rgba(19,36,26,0.08) 100%)',
              }}
            />
            <div
              className="absolute inset-0"
              style={{
                background: 'linear-gradient(180deg, transparent 58%, rgba(15,30,21,0.88) 100%)',
              }}
            />
          </div>

          <div
            key={heroIndex}
            className="relative z-10 p-6 sm:p-8 max-w-[74%] sm:max-w-[60%] space-y-3.5 animate-glass-enter"
          >
            <h1 className="text-xl sm:text-3xl font-bold text-[#F2F6EE] leading-snug tracking-tight">
              {activeSlide.titleBefore}
              <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-[#9FB98A] text-[#0E1E14] text-sm sm:text-xl font-extrabold align-middle shadow-sm">
                {activeSlide.badge}
              </span>
            </h1>

            <p className="text-xs sm:text-sm text-[#D6E3D2] leading-relaxed max-w-md">
              {activeSlide.description}
            </p>

            <div className="pt-1 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleHeroAction}
                className="btn-sage inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs sm:text-sm cursor-pointer min-h-[42px]"
              >
                <span>{activeSlide.cta}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Interactive Slider Dots */}
        <div className="flex items-center justify-center gap-2">
          {HERO_SLIDES.map((slide, idx) => (
            <button
              key={slide.badge}
              type="button"
              onClick={() => setHeroIndex(idx)}
              aria-label={`Slide ${idx + 1}: ${slide.cta}`}
              className={`h-2 rounded-full transition-all duration-300 cursor-pointer ${
                idx === heroIndex ? 'w-5 bg-[#CFE0BE]' : 'w-2 bg-white/25 hover:bg-white/45'
              }`}
            />
          ))}
        </div>
      </section>

      {/* Active Workspace Status Strip (Real Firestore / Guest State) */}
      <section className="glass-subpanel rounded-2xl px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
        {isAuthenticated && activeThesis ? (
          <>
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <Sparkles className="w-3.5 h-3.5 text-[#CFE0BE] shrink-0" />
              <span className="font-semibold text-[#F2F6EE] truncate max-w-[260px] sm:max-w-md">
                {activeThesis.title}
              </span>
              <span className="text-[#89A08E] hidden sm:inline">·</span>
              <span className="text-[#AFC2B2] tabular-nums">
                {totalWords.toLocaleString('id-ID')} kata · {references.length} pustaka
              </span>
              {activeTemplate && (
                <span className="text-[#CFE0BE] hidden md:inline">· {activeTemplate.shortName}</span>
              )}
            </div>
            <button
              type="button"
              onClick={() => onOpenEditor('assist')}
              className="text-xs font-semibold text-[#CFE0BE] hover:underline whitespace-nowrap cursor-pointer"
            >
              Lanjutkan Naskah →
            </button>
          </>
        ) : (
          <>
            <div className="flex items-center gap-2 text-[#D6E3D2] min-w-0">
              <Sparkles className="w-3.5 h-3.5 text-[#CFE0BE] shrink-0" />
              <span className="truncate">
                {isAuthenticated
                  ? `Halo ${userName || 'Peneliti'}, buat naskah Skripsi atau Makalah pertama Anda.`
                  : 'Mode eksplorasi aktif — masuk Google untuk menyimpan naskah & sinkronisasi Cloud.'}
              </span>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={onOpenWelcome}
                className="text-xs text-[#AFC2B2] hover:text-[#F2F6EE] cursor-pointer"
              >
                Menu Welcome
              </button>
              <button
                type="button"
                onClick={isAuthenticated ? () => onOpenCreateModal('skripsi') : onSignIn}
                className="text-xs font-semibold text-[#CFE0BE] hover:underline cursor-pointer"
              >
                {isAuthenticated ? '+ Buat Naskah' : 'Masuk Google →'}
              </button>
            </div>
          </>
        )}
      </section>

      {/* 4 Primary Category Tiles (matching Image 1: Makalah, Jurnal, Skripsi, Referensi) */}
      <section aria-label="Kategori Utama" className="grid grid-cols-4 gap-2.5 sm:gap-4">
        {[
          {
            label: 'Makalah',
            Icon: FileText,
            onClick: handleOpenMakalah,
          },
          {
            label: 'Jurnal',
            Icon: BookOpen,
            onClick: handleOpenJurnal,
          },
          {
            label: 'Skripsi',
            Icon: GraduationCap,
            onClick: handleOpenSkripsi,
          },
          {
            label: 'Referensi',
            Icon: Library,
            onClick: () => onOpenJournals('library'),
          },
        ].map((cat) => {
          const Icon = cat.Icon;
          return (
            <button
              key={cat.label}
              type="button"
              onClick={cat.onClick}
              className="glass-panel rounded-2xl py-4 px-2 sm:p-5 flex flex-col items-center justify-center gap-2.5 text-center transition-transform duration-200 hover:-translate-y-1 active:scale-95 cursor-pointer"
            >
              <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-[#CFE0BE]">
                <Icon className="w-5 h-5 sm:w-6 sm:h-6" />
              </div>
              <span className="text-xs sm:text-sm font-semibold text-[#F2F6EE]">{cat.label}</span>
            </button>
          );
        })}
      </section>

      {/* 2 Large Featured Action Cards (matching Image 1: AI Assistant & Cek Plagiasi) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <button
          type="button"
          onClick={() => onOpenEditor('assist')}
          className="glass-panel rounded-[22px] p-5 sm:p-6 text-left flex items-center justify-between gap-4 transition-transform duration-200 hover:-translate-y-1 active:scale-[0.99] cursor-pointer group"
        >
          <div className="space-y-2.5">
            <div className="w-11 h-11 rounded-2xl bg-[#9FB98A]/15 border border-[#CFE0BE]/25 flex items-center justify-center text-[#CFE0BE]">
              <Bot className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-[#F2F6EE]">AI Assistant</h2>
              <p className="text-xs sm:text-sm text-[#AFC2B2] mt-1 leading-relaxed">
                Bantu menulis, merangkum, dan mengembangkan ide
              </p>
            </div>
          </div>
          <span className="w-9 h-9 rounded-full bg-white/10 border border-white/15 flex items-center justify-center text-[#CFE0BE] shrink-0 group-hover:bg-[#CFE0BE] group-hover:text-[#0E1E14] transition-colors">
            <ArrowRight className="w-4 h-4" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => onOpenEditor('paraphrase')}
          className="glass-panel rounded-[22px] p-5 sm:p-6 text-left flex items-center justify-between gap-4 transition-transform duration-200 hover:-translate-y-1 active:scale-[0.99] cursor-pointer group"
        >
          <div className="space-y-2.5">
            <div className="w-11 h-11 rounded-2xl bg-[#9FB98A]/15 border border-[#CFE0BE]/25 flex items-center justify-center text-[#CFE0BE]">
              <BarChart3 className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-[#F2F6EE]">Cek Plagiasi</h2>
              <p className="text-xs sm:text-sm text-[#AFC2B2] mt-1 leading-relaxed">
                Parafrase AI &amp; pastikan karya Anda original
              </p>
            </div>
          </div>
          <span className="w-9 h-9 rounded-full bg-white/10 border border-white/15 flex items-center justify-center text-[#CFE0BE] shrink-0 group-hover:bg-[#CFE0BE] group-hover:text-[#0E1E14] transition-colors">
            <ArrowRight className="w-4 h-4" />
          </span>
        </button>
      </section>

      {/* Fitur Lainnya Section (matching Image 1: Parafrase, Buat Outline, Ekspor PDF, Ekspor Word) */}
      <section className="space-y-3.5">
        <div className="flex items-center justify-between">
          <h2 className="text-base sm:text-lg font-bold text-[#F2F6EE]">Fitur Lainnya</h2>
          <button
            type="button"
            onClick={() => setShowAllTools((prev) => !prev)}
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-[#CFE0BE] hover:underline cursor-pointer"
          >
            <span>{showAllTools ? 'Ringkas' : 'Lihat Semua'}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-4 gap-2.5 sm:gap-4">
          {[
            {
              label: 'Parafrase',
              Icon: Quote,
              onClick: () => onOpenEditor('paraphrase'),
            },
            {
              label: 'Buat Outline',
              Icon: ListChecks,
              onClick: onOpenDiagrams,
            },
            {
              label: 'Ekspor PDF',
              Icon: FileText,
              onClick: handleExportPdfClick,
            },
            {
              label: exportingDocx ? 'Proses...' : 'Ekspor Word',
              Icon: FileDown,
              onClick: handleExportWordClick,
            },
          ].map((tool) => {
            const Icon = tool.Icon;
            return (
              <button
                key={tool.label}
                type="button"
                onClick={tool.onClick}
                disabled={tool.label === 'Proses...'}
                className="glass-panel rounded-2xl py-4 px-2 sm:p-5 flex flex-col items-center justify-center gap-2.5 text-center transition-transform duration-200 hover:-translate-y-1 active:scale-95 cursor-pointer disabled:opacity-60"
              >
                <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-[#CFE0BE]">
                  <Icon className="w-5 h-5" />
                </div>
                <span className="text-[11px] sm:text-sm font-semibold text-[#F2F6EE] leading-tight">
                  {tool.label}
                </span>
              </button>
            );
          })}
        </div>

        {/* Expanded Complete Workspace Tools when user clicks Lihat Semua */}
        {showAllTools && (
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-1 animate-glass-enter">
            {[
              {
                label: 'Makalah SINTA',
                desc: 'Buat otomatis + pustaka SINTA',
                Icon: Sparkles,
                onClick: () => (!isAuthenticated ? onSignIn() : onOpenCreateModal('makalah')),
              },
              {
                label: 'Template Kampus',
                desc: 'SN-Dikti & unggah .docx/.pdf',
                Icon: FileSpreadsheet,
                onClick: onOpenTemplates,
              },
              {
                label: 'Audit Pustaka',
                desc: 'Validasi APA 7 / IEEE bebas eror',
                Icon: FileCheck2,
                onClick: () => onOpenJournals('library'),
              },
              {
                label: 'Diagram SVG',
                desc: 'Kerangka pemikiran berlapis',
                Icon: Layers,
                onClick: onOpenDiagrams,
              },
              {
                label: 'Pasang di HP',
                desc: 'Android WebAPK & iOS Safari',
                Icon: Smartphone,
                onClick: onOpenApk,
              },
            ].map((extra) => {
              const Icon = extra.Icon;
              return (
                <button
                  key={extra.label}
                  type="button"
                  onClick={extra.onClick}
                  className="glass-subpanel rounded-2xl p-4 text-left space-y-2 hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <Icon className="w-5 h-5 text-[#CFE0BE]" />
                  <div>
                    <div className="text-xs sm:text-sm font-semibold text-[#F2F6EE]">{extra.label}</div>
                    <div className="text-[11px] text-[#AFC2B2] mt-0.5">{extra.desc}</div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Clean Printable Academic PDF Export Modal */}
      {showPdfPreview && activeThesis && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Pratinjau Cetak PDF"
        >
          <div className="glass-panel rounded-3xl w-full max-w-3xl max-h-[88dvh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-3 no-print">
              <div>
                <h3 className="text-sm sm:text-base font-bold text-[#F2F6EE]">
                  Pratinjau Ekspor PDF
                </h3>
                <p className="text-xs text-[#AFC2B2]">
                  Klik Cetak / Simpan sebagai PDF melalui dialog browser Anda.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="btn-sage inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Cetak / Simpan PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowPdfPreview(false)}
                  aria-label="Tutup pratinjau PDF"
                  className="p-2 rounded-full hover:bg-white/10 text-[#AFC2B2] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="overflow-y-auto p-6 sm:p-10 bg-white text-slate-900 space-y-6 printable-manuscript">
              <div className="text-center border-b border-slate-200 pb-6 space-y-2">
                <p className="text-xs uppercase tracking-widest text-slate-500">
                  {activeThesis.docType === 'makalah'
                    ? 'Makalah Akademik'
                    : activeThesis.docType === 'jurnal'
                    ? 'Artikel Jurnal Ilmiah'
                    : 'Naskah Skripsi'}
                </p>
                <h1 className="text-xl font-bold leading-snug">{activeThesis.title}</h1>
                {activeThesis.subtitle && <p className="text-sm text-slate-600">{activeThesis.subtitle}</p>}
                <p className="text-sm font-medium pt-2">
                  {activeThesis.authorName} {activeThesis.nim ? `(${activeThesis.nim})` : ''}
                </p>
                <p className="text-xs text-slate-600">
                  {[activeThesis.department, activeThesis.faculty, activeThesis.university, activeThesis.year]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>

              {getDocOrder(activeThesis.docType || 'skripsi').map((key) => {
                const ch = chapters[key];
                if (!ch?.content?.trim()) return null;
                return (
                  <section key={key} className="space-y-2">
                    <h2 className="text-base font-bold border-b border-slate-100 pb-1">
                      {ch.title || key.toUpperCase()}
                    </h2>
                    <div className="text-sm leading-relaxed whitespace-pre-wrap">{ch.content}</div>
                  </section>
                );
              })}

              {references.length > 0 && (
                <section className="space-y-2 border-t border-slate-200 pt-4">
                  <h2 className="text-base font-bold">Daftar Pustaka</h2>
                  <ol className="space-y-1.5 text-xs leading-relaxed list-decimal pl-5">
                    {references.map((r) => (
                      <li key={r.id}>{formatCitation(r, activeThesis.citationStyle)}</li>
                    ))}
                  </ol>
                </section>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
