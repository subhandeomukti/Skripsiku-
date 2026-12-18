import { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Bot,
  ChevronRight,
  FileCheck2,
  FileDown,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  Layers,
  Library,
  ListChecks,
  Printer,
  Quote,
  Ruler,
  Search,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  X,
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

type StatTab = 'words' | 'chapters' | 'sinta';

function CircularRing({
  percent,
  strokeColor = '#E88326',
  trackColor = 'rgba(14, 45, 41, 0.14)',
  centerIcon,
}: {
  percent: number;
  strokeColor?: string;
  trackColor?: string;
  centerIcon: React.ReactNode;
}) {
  const clamped = Math.max(8, Math.min(100, Math.round(percent)));
  const r = 18;
  const c = 2 * Math.PI * r;
  const dashOffset = c - (clamped / 100) * c;

  return (
    <div className="relative w-12 h-12 shrink-0 flex items-center justify-center">
      <svg viewBox="0 0 44 44" className="w-12 h-12 -rotate-90" aria-hidden="true">
        <circle cx="22" cy="22" r={r} fill="none" stroke={trackColor} strokeWidth="4" />
        <circle
          cx="22"
          cy="22"
          r={r}
          fill="none"
          stroke={strokeColor}
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={dashOffset}
        />
      </svg>
      <div className="absolute inset-1.5 rounded-full bg-white/90 flex items-center justify-center shadow-xs">
        {centerIcon}
      </div>
    </div>
  );
}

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
  const [statTab, setStatTab] = useState<StatTab>('words');
  const [showAllTools, setShowAllTools] = useState(false);
  const [showPdfPreview, setShowPdfPreview] = useState(false);

  const activeTemplate = useMemo(
    () => (activeThesis ? getTemplateById(activeThesis.templateId, customTemplates) : null),
    [activeThesis, customTemplates]
  );

  const docOrder = useMemo(
    () => getDocOrder(activeThesis?.docType || 'skripsi'),
    [activeThesis?.docType]
  );

  const totalWords = useMemo(() => {
    if (!activeThesis) return 0;
    return docOrder.reduce((sum, key) => sum + countWords(chapters[key]?.content || ''), 0);
  }, [activeThesis, chapters, docOrder]);

  const filledChaptersCount = useMemo(() => {
    if (!activeThesis) return 0;
    return docOrder.filter((key) => countWords(chapters[key]?.content || '') > 20).length;
  }, [activeThesis, chapters, docOrder]);

  const verifiedRefsCount = useMemo(
    () => references.filter((r) => Boolean(r.doi?.trim()) || r.auditStatus === 'valid').length,
    [references]
  );

  const chartBars = useMemo(() => {
    const shortNames: Record<string, string> = {
      kata_pengantar: 'K.Pg',
      daftar_isi: 'D.Isi',
      abstrak: 'Abst',
      bab1: 'Bab I',
      bab2: 'Bab II',
      bab3: 'Bab III',
      bab4: 'Bab IV',
      bab5: 'Penutup',
    };

    if (statTab === 'sinta') {
      const total = Math.max(1, references.length);
      const withDoi = references.filter((r) => Boolean(r.doi?.trim())).length;
      const withPages = references.filter((r) => Boolean(r.pages?.trim())).length;
      const withQuote = references.filter((r) => Boolean(r.directQuote?.trim())).length;
      const withCity = references.filter((r) => Boolean(r.publisherCity?.trim())).length;
      const audited = references.filter((r) => r.auditStatus === 'valid').length;
      const entries = [
        { key: 'total', label: 'Pustaka', value: references.length, pct: Math.min(100, Math.max(18, (references.length / 8) * 100)) },
        { key: 'doi', label: 'DOI', value: withDoi, pct: Math.min(100, Math.max(18, (withDoi / total) * 100)) },
        { key: 'pages', label: 'Hlm', value: withPages, pct: Math.min(100, Math.max(18, (withPages / total) * 100)) },
        { key: 'quote', label: 'Kutip', value: withQuote, pct: Math.min(100, Math.max(18, (withQuote / total) * 100)) },
        { key: 'city', label: 'Kota', value: withCity, pct: Math.min(100, Math.max(18, (withCity / total) * 100)) },
        { key: 'audit', label: 'Audit', value: audited, pct: Math.min(100, Math.max(18, (audited / total) * 100)) },
      ];
      return entries;
    }

    const keys = docOrder.slice(0, 6);
    const counts = keys.map((k) => countWords(chapters[k]?.content || ''));
    const maxVal = Math.max(120, ...counts);

    return keys.map((key, idx) => {
      const words = counts[idx];
      const status = chapters[key]?.status || 'draft';
      const pct =
        statTab === 'chapters'
          ? status === 'final'
            ? 96
            : status === 'review'
            ? 68
            : words > 40
            ? 46
            : 20
          : Math.max(18, Math.round((words / maxVal) * 100));
      return {
        key,
        label: shortNames[key] || key,
        value: words,
        pct,
      };
    });
  }, [statTab, docOrder, chapters, references]);

  const peakBarKey = useMemo(() => {
    let best = chartBars[0]?.key || '';
    let bestPct = -1;
    for (const bar of chartBars) {
      if (bar.pct > bestPct) {
        bestPct = bar.pct;
        best = bar.key;
      }
    }
    return best;
  }, [chartBars]);

  const todayFormatted = useMemo(
    () =>
      new Intl.DateTimeFormat('id-ID', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
      }).format(new Date()),
    []
  );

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
        label: 'Buat Makalah Otomatis (Cover, Kata Pengantar, Daftar Isi, Bab I–III A4)',
        action: () => (!isAuthenticated ? onSignIn() : onOpenCreateModal('makalah')),
      },
      {
        label: 'Buat Artikel Jurnal Otomatis (Abstrak + Template Asli .docx)',
        action: () => (!isAuthenticated ? onSignIn() : onOpenCreateModal('jurnal')),
      },
      { label: 'Pencarian Jurnal SINTA, Kutipan Langsung & Kota Terbit', action: () => onOpenJournals('search', searchQuery) },
      { label: 'Manajemen Bab Skripsi (Abstrak–Bab V)', action: handleOpenSkripsi },
      { label: 'Audit Daftar Pustaka Bebas Eror', action: () => onOpenJournals('library') },
      { label: 'AI Assistant Penulisan Bab', action: () => onOpenEditor('assist') },
      { label: 'Parafrase AI Anti-Plagiasi', action: () => onOpenEditor('paraphrase') },
      { label: 'Buat Outline & Diagram Berlapis (SVG)', action: onOpenDiagrams },
      { label: 'Pedoman & Unggah Template Kampus/Jurnal', action: onOpenTemplates },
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

  const marginSummary = activeThesis
    ? `${activeThesis.marginTop ?? (activeThesis.docType === 'makalah' ? 4 : 3)}-${activeThesis.marginLeft ?? (activeThesis.docType === 'makalah' ? 3 : 4)}-${activeThesis.marginBottom ?? 3}-${activeThesis.marginRight ?? 3} cm`
    : '4-3-3-3 cm';

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-7 space-y-6 animate-glass-enter">
      {/* Top Personalized Greeting Row (Matching Reference Image 1 Screen 1) */}
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-3xl font-bold text-white tracking-tight truncate">
            Halo, {userName || 'Peneliti'}!
          </h1>
          <p className="text-xs sm:text-sm text-[#C7D9D3] mt-0.5">
            Ringkasan naskah Anda hari ini · {todayFormatted}
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onOpenWelcome}
            title="Menu Sambutan SkripsiKu"
            aria-label="Menu Sambutan SkripsiKu"
            className="w-11 h-11 rounded-full bg-white/15 border border-white/25 flex items-center justify-center text-white hover:bg-white/25 transition-colors cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onOpenTemplates}
            title="Pengaturan Template & Margin"
            aria-label="Pengaturan Template dan Margin"
            className="w-11 h-11 rounded-full bg-white/15 border border-white/25 flex items-center justify-center text-white hover:bg-white/25 transition-colors cursor-pointer"
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onOpenApk}
            title="Aplikasi SkripsiKu"
            className="w-11 h-11 rounded-full overflow-hidden border-2 border-white/70 shadow-md shrink-0 cursor-pointer"
          >
            <img
              src="/assets/aistudio/Ikon_SkripsiKu__Topi_Wisuda_dan_Buku_bdbd8e32.png"
              alt="Ikon SkripsiKu"
              className="w-full h-full object-cover"
            />
          </button>
        </div>
      </div>

      {/* Signature Frosted Pill Search Bar (Matching Reference Image 1 Screen 1) */}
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
          <span className="w-9 h-9 rounded-full bg-white flex items-center justify-center text-[#0D2E2A] absolute left-1.5 top-1/2 -translate-y-1/2 pointer-events-none shadow-xs">
            <Search className="w-4 h-4" />
          </span>
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari topik jurnal SINTA, fitur penulisan, atau template..."
            aria-label="Cari topik jurnal SINTA, fitur penulisan, atau template"
            className="mist-search w-full pl-12 pr-10 py-3 rounded-full text-sm font-medium min-h-[48px]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Hapus pencarian"
              className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-[#3F5E59] hover:text-[#0E2D29] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </form>

        {/* Live Search Dropdown */}
        {searchQuery.trim().length > 0 && (
          <div className="absolute left-0 right-0 top-14 z-30 glass-panel rounded-3xl p-2.5 space-y-1 shadow-2xl">
            {filteredSearch.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => {
                  item.action();
                  setSearchQuery('');
                }}
                className="w-full text-left px-3.5 py-2.5 rounded-2xl text-xs sm:text-sm text-white hover:bg-white/15 flex items-center justify-between gap-2 cursor-pointer"
              >
                <span>{item.label}</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#D8EAE4] shrink-0" />
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                onOpenJournals('search', searchQuery.trim());
                setSearchQuery('');
              }}
              className="w-full text-left px-3.5 py-2.5 rounded-2xl text-xs sm:text-sm text-white bg-white/10 hover:bg-white/20 flex items-center justify-between gap-2 cursor-pointer"
            >
              <span>Cari jurnal SINTA &amp; kutipan langsung untuk &ldquo;{searchQuery.trim()}&rdquo;</span>
              <Search className="w-3.5 h-3.5 shrink-0" />
            </button>
          </div>
        )}
      </div>

      {/* Main 12-Col Bento Grid uniting Screen 1 (Stats & Featured), Screen 2 (Chart & Area Curve), Screen 3 (Profile List) */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN (7 cols): Stat Snapshot + Featured Makalah/Jurnal/Skripsi + Category Tiles */}
        <div className="lg:col-span-7 space-y-6">
          {/* Today's Writing Stats */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base sm:text-lg font-bold text-white">Statistik Naskah</h2>
              <button
                type="button"
                onClick={() => (activeThesis ? onOpenEditor('assist') : onOpenCreateModal('makalah'))}
                className="text-xs font-medium text-[#D5E6E0] hover:text-white cursor-pointer"
              >
                {activeThesis ? 'Buka Editor →' : 'Mulai Naskah →'}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              {/* Card 1: Total Words with Amber Progress Ring */}
              <div className="mist-card rounded-[24px] p-4 flex flex-col justify-between gap-3">
                <div className="text-xs font-medium text-[#3F5E59]">Total Kata Naskah</div>
                <div className="flex items-end justify-between gap-2">
                  <div>
                    <div className="text-2xl font-bold text-[#0E2D29] tabular-nums leading-none">
                      {totalWords.toLocaleString('id-ID')}
                    </div>
                    <div className="text-[11px] font-medium text-[#3F5E59] mt-1">
                      {activeThesis ? 'Kata tersimpan' : 'Belum ada draf'}
                    </div>
                  </div>
                  <CircularRing
                    percent={activeThesis ? Math.min(100, (totalWords / 1500) * 100) : 12}
                    strokeColor="#E88326"
                    centerIcon={<FileText className="w-4 h-4 text-[#E88326]" />}
                  />
                </div>
              </div>

              {/* Card 2: Verified References with Amber Progress Ring */}
              <div className="mist-card rounded-[24px] p-4 flex flex-col justify-between gap-3">
                <div className="text-xs font-medium text-[#3F5E59]">Referensi SINTA</div>
                <div className="flex items-end justify-between gap-2">
                  <div>
                    <div className="text-2xl font-bold text-[#0E2D29] tabular-nums leading-none">
                      {references.length}
                    </div>
                    <div className="text-[11px] font-medium text-[#3F5E59] mt-1 tabular-nums">
                      {verifiedRefsCount} ber-DOI / valid
                    </div>
                  </div>
                  <CircularRing
                    percent={references.length > 0 ? Math.min(100, (references.length / 6) * 100) : 12}
                    strokeColor="#E88326"
                    centerIcon={<BookOpen className="w-4 h-4 text-[#E88326]" />}
                  />
                </div>
              </div>

              {/* Card 3: Chapter Completion with Pine-Teal Progress Ring */}
              <div className="mist-card rounded-[24px] p-4 flex flex-col justify-between gap-3">
                <div className="text-xs font-medium text-[#3F5E59]">Kelengkapan Bab</div>
                <div className="flex items-end justify-between gap-2">
                  <div>
                    <div className="text-2xl font-bold text-[#0E2D29] tabular-nums leading-none">
                      {filledChaptersCount}/{docOrder.length}
                    </div>
                    <div className="text-[11px] font-medium text-[#3F5E59] mt-1">
                      {activeThesis?.docType === 'makalah'
                        ? 'Makalah A4'
                        : activeThesis?.docType === 'jurnal'
                        ? 'Artikel Jurnal'
                        : 'Bagian Skripsi'}
                    </div>
                  </div>
                  <CircularRing
                    percent={(filledChaptersCount / Math.max(1, docOrder.length)) * 100}
                    strokeColor="#0D2E2A"
                    centerIcon={<GraduationCap className="w-4 h-4 text-[#0D2E2A]" />}
                  />
                </div>
              </div>
            </div>
          </section>

          {/* Featured Frosted Workspace Hero Card (Matching Screen 1 "Today's workout" Light Card) */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base sm:text-lg font-bold text-white">
                {activeThesis ? 'Naskah Aktif Saat Ini' : 'Mulai Pembuatan Otomatis'}
              </h2>
              <button
                type="button"
                onClick={() => (!isAuthenticated ? onSignIn() : onOpenCreateModal('makalah'))}
                className="text-xs font-medium text-[#D5E6E0] hover:text-white cursor-pointer"
              >
                + Naskah Baru
              </button>
            </div>

            <div className="mist-card rounded-[28px] p-5 sm:p-6 flex flex-col sm:flex-row items-stretch justify-between gap-5">
              <div className="flex-1 flex flex-col justify-between space-y-4">
                <div className="space-y-1.5">
                  <div className="text-xs font-semibold text-[#3F5E59]">
                    {activeThesis
                      ? `${activeThesis.docType === 'makalah' ? 'Makalah Tanpa Abstrak' : activeThesis.docType === 'jurnal' ? 'Artikel Jurnal' : 'Skripsi'} · ${activeTemplate?.shortName || 'Standar A4'}`
                      : 'Makalah · Jurnal · Skripsi'}
                  </div>
                  <h3 className="text-lg sm:text-2xl font-bold text-[#0E2D29] leading-snug line-clamp-2">
                    {activeThesis
                      ? activeThesis.title
                      : 'Susun Makalah & Jurnal Otomatis Referensi SINTA'}
                  </h3>
                  <p className="text-xs sm:text-sm text-[#3F5E59] leading-relaxed">
                    {activeThesis
                      ? `${totalWords.toLocaleString('id-ID')} kata tertulis · Gaya sitasi ${activeThesis.citationStyle} · Format ${activeThesis.paperSize || 'A4'} (${marginSummary})`
                      : 'Unggah cover untuk Makalah A4 (4-3-3-3 cm) atau unggah template .docx Jurnal agar tata letak, font, dan spasi tetap utuh.'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleOpenMakalah}
                    className="btn-teal px-4 py-2.5 rounded-full text-xs cursor-pointer min-h-[40px] whitespace-nowrap"
                  >
                    Makalah Otomatis
                  </button>
                  <button
                    type="button"
                    onClick={handleOpenJurnal}
                    className="px-4 py-2.5 rounded-full bg-white/85 hover:bg-white text-[#0E2D29] font-semibold text-xs border border-white transition-colors cursor-pointer min-h-[40px] whitespace-nowrap"
                  >
                    Jurnal Template
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      activeThesis ? onOpenEditor('assist') : isAuthenticated ? onOpenCreateModal('skripsi') : onSignIn()
                    }
                    aria-label={activeThesis ? 'Lanjutkan Edit Naskah' : 'Buat Skripsi Baru'}
                    className="ml-auto w-10 h-10 rounded-full bg-[#0D2E2A] text-white flex items-center justify-center hover:bg-[#16423D] transition-colors shrink-0 cursor-pointer"
                  >
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="sm:w-36 rounded-2xl bg-[#0D100F] border border-black/15 p-3 flex sm:flex-col items-center justify-center gap-3 shrink-0 shadow-inner">
                <img
                  src="/assets/aistudio/Ikon_SkripsiKu__Topi_Wisuda_dan_Buku_bdbd8e32.png"
                  alt="Logo Akademik SkripsiKu"
                  className="w-16 h-16 sm:w-24 sm:h-24 rounded-2xl object-cover"
                />
                <div className="text-left sm:text-center">
                  <div className="text-xs font-bold text-white">SkripsiKu</div>
                  <div className="text-[10px] text-[#B7C9C3]">Siap Ekspor .docx</div>
                </div>
              </div>
            </div>
          </section>

          {/* 4 Quick Category Tiles */}
          <section aria-label="Menu Kategori Naskah" className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: 'Makalah', sub: 'Cover & Bab I–III', Icon: FileText, onClick: handleOpenMakalah },
              { label: 'Jurnal', sub: 'Ikut Template', Icon: BookOpen, onClick: handleOpenJurnal },
              { label: 'Skripsi', sub: 'Abstrak–Bab V', Icon: GraduationCap, onClick: handleOpenSkripsi },
              {
                label: 'Pustaka',
                sub: 'SINTA & Kutipan',
                Icon: Library,
                onClick: () => onOpenJournals('search'),
              },
            ].map((cat) => {
              const Icon = cat.Icon;
              return (
                <button
                  key={cat.label}
                  type="button"
                  onClick={cat.onClick}
                  className="mist-card rounded-[22px] p-4 text-left flex flex-col justify-between gap-3 transition-transform duration-150 hover:-translate-y-0.5 active:scale-[0.98] cursor-pointer"
                >
                  <div className="w-10 h-10 rounded-full bg-white flex items-center justify-center text-[#0D2E2A] shadow-xs">
                    <Icon className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-[#0E2D29]">{cat.label}</div>
                    <div className="text-[11px] text-[#3F5E59] mt-0.5">{cat.sub}</div>
                  </div>
                </button>
              );
            })}
          </section>

          {/* Complete Tools Grid (Expandable) */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base sm:text-lg font-bold text-white">Alat Penulisan &amp; Ekspor</h2>
              <button
                type="button"
                onClick={() => setShowAllTools((prev) => !prev)}
                className="text-xs font-medium text-[#D5E6E0] hover:text-white cursor-pointer"
              >
                {showAllTools ? 'Ringkas' : 'Lihat Semua →'}
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: 'AI Assistant', Icon: Bot, onClick: () => onOpenEditor('assist') },
                { label: 'Parafrase AI', Icon: Quote, onClick: () => onOpenEditor('paraphrase') },
                { label: 'Ekspor PDF', Icon: Printer, onClick: handleExportPdfClick },
                {
                  label: exportingDocx ? 'Proses...' : 'Ekspor .docx',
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
                    className="mist-card rounded-[20px] p-3.5 flex items-center gap-3 text-left transition-transform duration-150 hover:-translate-y-0.5 active:scale-95 cursor-pointer disabled:opacity-60 min-h-[56px]"
                  >
                    <span className="w-9 h-9 rounded-full bg-white flex items-center justify-center text-[#0D2E2A] shrink-0 shadow-xs">
                      <Icon className="w-4 h-4" />
                    </span>
                    <span className="text-xs font-bold text-[#0E2D29] leading-tight">
                      {tool.label}
                    </span>
                  </button>
                );
              })}
            </div>

            {showAllTools && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 animate-glass-enter">
                {[
                  {
                    label: 'Template Kampus',
                    Icon: FileSpreadsheet,
                    onClick: onOpenTemplates,
                  },
                  {
                    label: 'Audit Pustaka',
                    Icon: FileCheck2,
                    onClick: () => onOpenJournals('library'),
                  },
                  {
                    label: 'Diagram SVG',
                    Icon: Layers,
                    onClick: onOpenDiagrams,
                  },
                  {
                    label: 'Outline Riset',
                    Icon: ListChecks,
                    onClick: onOpenDiagrams,
                  },
                ].map((extra) => {
                  const Icon = extra.Icon;
                  return (
                    <button
                      key={extra.label}
                      type="button"
                      onClick={extra.onClick}
                      className="mist-row rounded-2xl p-3.5 flex items-center gap-2.5 text-left cursor-pointer min-h-[52px]"
                    >
                      <Icon className="w-4 h-4 text-[#E4F0EC] shrink-0" />
                      <span className="text-xs font-semibold text-white">{extra.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* RIGHT COLUMN (5 cols): Screen 2 Statistic Chart + Nested Area Metric + Screen 3 Profile Action Rows */}
        <div className="lg:col-span-5 space-y-6">
          {/* Dark Eucalyptus Statistic Card matching Image 1 Middle Screen */}
          <section className="glass-panel rounded-[30px] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base sm:text-lg font-bold text-white">Statistik Progres</h2>
              <span className="text-xs text-[#C7D9D3] tabular-nums">
                {activeThesis ? activeThesis.citationStyle : 'APA7'}
              </span>
            </div>

            {/* 3 Segmented Pill Tabs matching Screen 2 */}
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'words' as const, label: 'Kata/Bab' },
                { id: 'chapters' as const, label: 'Status' },
                { id: 'sinta' as const, label: 'SINTA' },
              ].map((t) => {
                const active = statTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setStatTab(t.id)}
                    className={`py-2 px-3 rounded-full text-xs font-semibold transition-all cursor-pointer min-h-[38px] whitespace-nowrap ${
                      active
                        ? 'bg-white text-[#0D2E2A] shadow-sm'
                        : 'bg-transparent text-white/85 border border-white/25 hover:bg-white/10'
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>

            {/* Light Frosted Vertical Bar Chart Card matching Screen 2 */}
            <div className="mist-card rounded-[24px] p-4 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-2xl font-bold text-[#0E2D29] tabular-nums leading-none">
                    {statTab === 'sinta'
                      ? references.length
                      : totalWords.toLocaleString('id-ID')}
                  </div>
                  <div className="text-[11px] font-medium text-[#3F5E59] mt-1">
                    {statTab === 'sinta'
                      ? 'referensi SINTA & DOI'
                      : statTab === 'chapters'
                      ? 'kata tersebar di bab aktif'
                      : 'total kata naskah aktif'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    statTab === 'sinta' ? onOpenJournals('library') : onOpenEditor('assist')
                  }
                  className="px-3 py-1.5 rounded-full bg-white text-[#0E2D29] text-[11px] font-semibold shadow-xs hover:bg-[#0D2E2A] hover:text-white transition-colors cursor-pointer"
                >
                  {statTab === 'sinta' ? 'Lihat Pustaka' : 'Kelola Bab'}
                </button>
              </div>

              {/* Vertical Pill Bars */}
              <div className="h-36 grid grid-cols-6 gap-2 items-end pt-2">
                {chartBars.map((bar) => {
                  const isPeak = bar.key === peakBarKey;
                  return (
                    <button
                      key={bar.key}
                      type="button"
                      onClick={() =>
                        statTab === 'sinta' ? onOpenJournals('library') : onOpenEditor('assist')
                      }
                      title={`${bar.label}: ${bar.value}`}
                      className="h-full flex flex-col items-center justify-end gap-1.5 group cursor-pointer"
                    >
                      <div className="w-full flex-1 flex items-end justify-center">
                        <div
                          style={{ height: `${bar.pct}%` }}
                          className={`w-full max-w-[34px] rounded-t-xl rounded-b-lg transition-all duration-300 ${
                            isPeak
                              ? 'bg-[#0D2E2A] shadow-md'
                              : 'bg-white/75 border border-white group-hover:bg-white'
                          }`}
                        />
                      </div>
                      <span
                        className={`text-[10px] font-medium truncate max-w-full ${
                          isPeak ? 'text-[#0E2D29] font-bold' : 'text-[#46635E]'
                        }`}
                      >
                        {bar.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Bottom 2-Column Nested Metric Split (Matching Screen 2 Bottom: Wave Curve + 2 Stacked Metric Cards) */}
            <div className="grid grid-cols-2 gap-3">
              {/* Left Area Wave Card */}
              <div className="mist-card rounded-[24px] p-4 flex flex-col justify-between min-h-[164px]">
                <div className="w-9 h-9 rounded-full bg-white flex items-center justify-center text-[#0D2E2A] shadow-xs">
                  <Sparkles className="w-4 h-4" />
                </div>

                {/* Smooth SVG Area Spline Curve */}
                <svg viewBox="0 0 160 64" className="w-full h-14 my-1" aria-hidden="true">
                  <defs>
                    <linearGradient id="mistCurveGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#1B4640" stopOpacity="0.6" />
                      <stop offset="100%" stopColor="#1B4640" stopOpacity="0.02" />
                    </linearGradient>
                  </defs>
                  <path
                    d="M0 54 C 24 52, 34 26, 52 30 C 70 34, 78 14, 92 14 C 106 14, 114 38, 132 34 C 145 31, 152 44, 160 40 L 160 64 L 0 64 Z"
                    fill="url(#mistCurveGrad)"
                  />
                  <path
                    d="M0 54 C 24 52, 34 26, 52 30 C 70 34, 78 14, 92 14 C 106 14, 114 38, 132 34 C 145 31, 152 44, 160 40"
                    fill="none"
                    stroke="#0D2E2A"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                  <circle cx="92" cy="14" r="4.5" fill="#FFFFFF" stroke="#0D2E2A" strokeWidth="2.5" />
                </svg>

                <div>
                  <div className="text-[11px] font-medium text-[#3F5E59]">Rata-rata Kata/Bab</div>
                  <div className="text-xl font-bold text-[#0E2D29] tabular-nums">
                    {Math.round(totalWords / Math.max(1, docOrder.length)).toLocaleString('id-ID')}{' '}
                    <span className="text-xs font-medium text-[#3F5E59]">kata</span>
                  </div>
                </div>
              </div>

              {/* Right 2 Stacked Cards */}
              <div className="flex flex-col gap-3">
                <button
                  type="button"
                  onClick={onOpenTemplates}
                  className="mist-card rounded-[22px] p-3.5 text-left flex-1 flex flex-col justify-between cursor-pointer hover:brightness-[1.02] transition-all"
                >
                  <div className="w-8 h-8 rounded-full bg-white flex items-center justify-center text-[#E88326] shadow-xs">
                    <Ruler className="w-4 h-4" />
                  </div>
                  <div className="pt-2">
                    <div className="text-[11px] font-medium text-[#3F5E59]">Kertas &amp; Margin</div>
                    <div className="text-sm font-bold text-[#0E2D29] tabular-nums">
                      {activeThesis?.paperSize || 'A4'} · {marginSummary}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={onOpenApk}
                  className="mist-card rounded-[22px] p-3.5 text-left flex-1 flex flex-col justify-between cursor-pointer hover:brightness-[1.02] transition-all"
                >
                  <div className="w-8 h-8 rounded-full bg-white flex items-center justify-center text-[#0D2E2A] shadow-xs">
                    <Smartphone className="w-4 h-4" />
                  </div>
                  <div className="pt-2">
                    <div className="text-[11px] font-medium text-[#3F5E59]">Pasang Aplikasi</div>
                    <div className="text-sm font-bold text-[#0E2D29]">Android &amp; iOS</div>
                  </div>
                </button>
              </div>
            </div>
          </section>

          {/* Profile-Style Frosted Settings & Action List Rows (Matching Image 1 Right Screen) */}
          <section className="space-y-2.5">
            <h2 className="text-sm font-bold text-white px-1">Pintasan Ruang Kerja</h2>
            {[
              {
                label: 'Pencarian Jurnal SINTA & Kutipan Langsung',
                Icon: Search,
                onClick: () => onOpenJournals('search'),
              },
              {
                label: 'Unggah Template Jurnal & Cover Logo Kampus',
                Icon: FileSpreadsheet,
                onClick: onOpenTemplates,
              },
              {
                label: 'Bagikan Link & File HTML Download APK',
                Icon: Smartphone,
                onClick: onOpenApk,
              },
            ].map((row) => {
              const Icon = row.Icon;
              return (
                <button
                  key={row.label}
                  type="button"
                  onClick={row.onClick}
                  className="mist-row w-full rounded-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-left cursor-pointer min-h-[54px]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-9 h-9 rounded-full bg-white/90 text-[#0D2E2A] flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4" />
                    </span>
                    <span className="text-xs sm:text-sm font-semibold text-white truncate">
                      {row.label}
                    </span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-white/80 shrink-0" />
                </button>
              );
            })}
          </section>
        </div>
      </div>

      {/* Clean Printable Academic PDF Export Modal */}
      {showPdfPreview && activeThesis && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Pratinjau Cetak PDF"
        >
          <div className="glass-panel rounded-3xl w-full max-w-3xl max-h-[88dvh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-white/15 flex items-center justify-between gap-3 no-print">
              <div>
                <h3 className="text-sm sm:text-base font-bold text-white">
                  Pratinjau Ekspor PDF
                </h3>
                <p className="text-xs text-[#C7D9D3]">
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
                  className="p-2 rounded-full hover:bg-white/15 text-[#C7D9D3] cursor-pointer"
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
