import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  BookmarkPlus,
  Check,
  CheckCircle2,
  ClipboardCopy,
  ExternalLink,
  Library,
  Plus,
  Quote,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type {
  CitationStyle,
  JournalSearchResult,
  ReferenceSourceType,
  Thesis,
  ThesisReference,
} from '../types/thesis';
import { formatCitation } from '../utils/citationFormatter';

interface JournalAndLibraryViewProps {
  activeThesis: Thesis | null;
  references: ThesisReference[];
  isAuthenticated: boolean;
  onRequireSignIn: () => void;
  onAddReference: (
    thesisId: string,
    ref: Omit<ThesisReference, 'id' | 'thesisId' | 'ownerId' | 'createdAt' | 'updatedAt'>
  ) => Promise<string | undefined>;
  onUpdateReferenceAudit: (
    thesisId: string,
    refId: string,
    auditStatus: ThesisReference['auditStatus'],
    auditNotes: string
  ) => Promise<void>;
  onDeleteReference: (thesisId: string, refId: string) => Promise<void>;
  initialSubView?: 'search' | 'library';
  initialQuery?: string;
}

const AUDIT_STATUS_UI: Record<
  ThesisReference['auditStatus'],
  { label: string; textClass: string; Icon: typeof CheckCircle2 }
> = {
  unchecked: { label: 'Belum Diaudit', textClass: 'text-[#AFC2B2]', Icon: Library },
  valid: { label: 'Valid · Bebas Eror', textClass: 'text-[#CFE0BE]', Icon: CheckCircle2 },
  warning: { label: 'Perlu Dilengkapi', textClass: 'text-amber-300', Icon: AlertTriangle },
  error: { label: 'Format Eror', textClass: 'text-red-300', Icon: AlertCircle },
};

export function JournalAndLibraryView({
  activeThesis,
  references,
  isAuthenticated,
  onRequireSignIn,
  onAddReference,
  onUpdateReferenceAudit,
  onDeleteReference,
  initialSubView,
  initialQuery,
}: JournalAndLibraryViewProps) {
  const [subView, setSubView] = useState<'search' | 'library'>(initialSubView || 'search');

  // Journal search state
  const [searchQuery, setSearchQuery] = useState(initialQuery || '');

  useEffect(() => {
    if (initialSubView) {
      setSubView(initialSubView);
    }
  }, [initialSubView]);

  useEffect(() => {
    if (initialQuery) {
      setSearchQuery(initialQuery);
    }
  }, [initialQuery]);
  const [scope, setScope] = useState<'all' | 'global' | 'sinta'>('all');
  const [yearFrom, setYearFrom] = useState('2020');
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [results, setResults] = useState<JournalSearchResult[]>([]);
  const [groundedSources, setGroundedSources] = useState<Array<{ title: string; url: string }>>([]);
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>({});
  const [copiedQuoteId, setCopiedQuoteId] = useState<string | null>(null);

  // Manual reference add state
  const [showManualForm, setShowManualForm] = useState(false);
  const [manualTitle, setManualTitle] = useState('');
  const [manualAuthors, setManualAuthors] = useState('');
  const [manualYear, setManualYear] = useState('2024');
  const [manualJournal, setManualJournal] = useState('');
  const [manualVolume, setManualVolume] = useState('');
  const [manualIssue, setManualIssue] = useState('');
  const [manualPages, setManualPages] = useState('');
  const [manualDoi, setManualDoi] = useState('');
  const [manualPublisherCity, setManualPublisherCity] = useState('');
  const [manualDirectQuote, setManualDirectQuote] = useState('');
  const [manualSinta, setManualSinta] = useState('');
  const [manualType, setManualType] = useState<ReferenceSourceType>('journal');

  // Bibliography audit state
  const [auditing, setAuditing] = useState(false);
  const [auditSummary, setAuditSummary] = useState<string | null>(null);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [auditDetailsById, setAuditDetailsById] = useState<
    Record<string, { formattedCitation: string; issues: string[] }>
  >({});

  const citationStyle: CitationStyle = activeThesis?.citationStyle || 'APA7';

  const handleSearch = async (e: FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim().length < 2) {
      setSearchError('Masukkan minimal 2 karakter kata kunci pencarian.');
      return;
    }
    setSearching(true);
    setSearchError(null);
    try {
      const res = await fetch('/api/journals/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: searchQuery, scope, yearFrom }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal mencari jurnal.');
      }
      setResults(data.results || []);
      setGroundedSources(data.groundedSources || []);
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Gagal menghubungi server pencarian jurnal.');
    } finally {
      setSearching(false);
    }
  };

  const handleCopyQuote = async (id: string, quoteText: string) => {
    try {
      await navigator.clipboard.writeText(quoteText);
      setCopiedQuoteId(id);
      setTimeout(() => setCopiedQuoteId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleSaveJournal = async (item: JournalSearchResult) => {
    if (!isAuthenticated || !activeThesis) {
      onRequireSignIn();
      return;
    }
    setSearchError(null);
    try {
      await onAddReference(activeThesis.id, {
        title: item.title,
        authors: item.authors,
        year: item.year,
        journal: item.journal,
        volume: item.volume || '',
        issue: item.issue || '',
        pages: item.pages || '',
        doi: item.doi || '',
        url: item.url || '',
        publisherCity: item.publisherCity || '',
        directQuote: item.directQuote || '',
        sintaRank: item.sintaRank || '',
        sourceType: 'journal',
        auditStatus: 'unchecked',
        auditNotes: '',
      });
      setSavedIds((prev) => ({ ...prev, [item.id]: true }));
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Gagal menyimpan referensi ke daftar pustaka.');
    }
  };

  const handleManualSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated || !activeThesis) {
      onRequireSignIn();
      return;
    }
    if (!manualTitle.trim() || !manualAuthors.trim()) return;
    setAuditError(null);
    try {
      await onAddReference(activeThesis.id, {
        title: manualTitle,
        authors: manualAuthors,
        year: manualYear || String(new Date().getFullYear()),
        journal: manualJournal,
        volume: manualVolume,
        issue: manualIssue,
        pages: manualPages,
        doi: manualDoi,
        url: '',
        publisherCity: manualPublisherCity,
        directQuote: manualDirectQuote,
        sintaRank: manualSinta,
        sourceType: manualType,
        auditStatus: 'unchecked',
        auditNotes: '',
      });
      setManualTitle('');
      setManualAuthors('');
      setManualJournal('');
      setManualVolume('');
      setManualIssue('');
      setManualPages('');
      setManualDoi('');
      setManualPublisherCity('');
      setManualDirectQuote('');
      setManualSinta('');
      setShowManualForm(false);
    } catch (err) {
      setAuditError(err instanceof Error ? err.message : 'Gagal menyimpan referensi manual.');
    }
  };

  const handleRunAudit = async () => {
    if (!isAuthenticated || !activeThesis) {
      onRequireSignIn();
      return;
    }
    if (references.length === 0) return;
    setAuditing(true);
    setAuditError(null);
    setAuditSummary(null);
    try {
      const res = await fetch('/api/ai/audit-bibliography', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          references: references.slice(0, 50),
          citationStyle,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal mengaudit daftar pustaka.');
      }

      const detailMap: Record<string, { formattedCitation: string; issues: string[] }> = {};
      for (const item of data.results || []) {
        detailMap[item.id] = {
          formattedCitation: item.formattedCitation || '',
          issues: Array.isArray(item.issues) ? item.issues : [],
        };
        const status =
          item.auditStatus === 'valid' || item.auditStatus === 'warning' || item.auditStatus === 'error'
            ? item.auditStatus
            : 'warning';
        const noteText = [item.auditNotes, ...(item.issues || [])].filter(Boolean).join(' · ');
        await onUpdateReferenceAudit(activeThesis.id, item.id, status, noteText);
      }

      setAuditDetailsById(detailMap);
      setAuditSummary(data.summary || 'Audit daftar pustaka selesai.');
    } catch (err) {
      setAuditError(err instanceof Error ? err.message : 'Terjadi kesalahan saat audit daftar pustaka.');
    } finally {
      setAuditing(false);
    }
  };

  const validCount = references.filter((r) => r.auditStatus === 'valid').length;
  const issueCount = references.filter((r) => r.auditStatus === 'warning' || r.auditStatus === 'error').length;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#F2F6EE]">
            Jurnal Global, SINTA & Audit Pustaka
          </h1>
          <p className="text-xs sm:text-sm text-[#AFC2B2] mt-1">
            Cari literatur ilmiah terverifikasi dari OpenAlex, Crossref, dan jurnal terindeks SINTA lalu audit sitasi bebas eror.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 glass-subpanel rounded-xl text-xs shrink-0">
          <button
            type="button"
            onClick={() => setSubView('search')}
            className={`px-3.5 py-2 rounded-lg font-semibold transition-colors whitespace-nowrap cursor-pointer min-h-[42px] ${
              subView === 'search' ? 'bg-[#CFE0BE] text-[#0E1E14]' : 'text-[#AFC2B2] hover:text-[#F2F6EE]'
            }`}
          >
            Cari Jurnal Global & SINTA
          </button>
          <button
            type="button"
            onClick={() => setSubView('library')}
            className={`px-3.5 py-2 rounded-lg font-semibold transition-colors whitespace-nowrap cursor-pointer min-h-[42px] ${
              subView === 'library' ? 'bg-[#CFE0BE] text-[#0E1E14]' : 'text-[#AFC2B2] hover:text-[#F2F6EE]'
            }`}
          >
            Daftar Pustaka ({references.length})
          </button>
        </div>
      </div>

      {subView === 'search' && (
        <div className="space-y-6 animate-glass-enter">
          <form
            onSubmit={handleSearch}
            className="glass-panel rounded-2xl p-5 grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
          >
            <div className="md:col-span-6">
              <label className="block text-xs font-semibold text-[#D6E3D2] mb-1.5">
                Kata Kunci Riset / Judul / Topik
              </label>
              <div className="relative">
                <Search className="w-4 h-4 text-[#89A08E] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Contoh: machine learning deteksi plagiarisme atau akuntansi SINTA"
                  className="glass-input w-full pl-10 pr-3.5 py-2.5 text-base sm:text-sm rounded-xl"
                />
              </div>
            </div>

            <div className="md:col-span-3">
              <label className="block text-xs font-semibold text-[#D6E3D2] mb-1.5">Indeks Sumber</label>
              <select
                value={scope}
                onChange={(e) => setScope(e.target.value as 'all' | 'global' | 'sinta')}
                className="glass-input w-full px-3 py-2.5 text-base sm:text-sm rounded-xl"
              >
                <option value="all" className="bg-[#122218]">Semua (Global + SINTA)</option>
                <option value="global" className="bg-[#122218]">Global (OpenAlex & Crossref)</option>
                <option value="sinta" className="bg-[#122218]">SINTA & Jurnal Indonesia</option>
              </select>
            </div>

            <div className="md:col-span-1">
              <label className="block text-xs font-semibold text-[#D6E3D2] mb-1.5">Sejak</label>
              <input
                type="number"
                min="2000"
                max={new Date().getFullYear() + 1}
                value={yearFrom}
                onChange={(e) => setYearFrom(e.target.value)}
                className="glass-input w-full px-2.5 py-2.5 text-base sm:text-sm font-mono tabular-nums rounded-xl"
              />
            </div>

            <div className="md:col-span-2">
              <button
                type="submit"
                disabled={searching}
                className="btn-sage w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm rounded-full disabled:opacity-60 cursor-pointer min-h-[44px]"
              >
                {searching ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                <span>{searching ? 'Mencari...' : 'Cari'}</span>
              </button>
            </div>
          </form>

          {searchError && (
            <div className="p-4 rounded-2xl bg-red-950/50 border border-red-400/30 text-sm text-red-200">
              {searchError}
            </div>
          )}

          {groundedSources.length > 0 && (
            <div className="glass-panel rounded-2xl p-5 space-y-3">
              <h3 className="text-sm font-semibold text-[#F2F6EE]">
                Tautan Jurnal Terindeks SINTA / Portal Akademik Indonesia
              </h3>
              <div className="grid sm:grid-cols-2 gap-2.5">
                {groundedSources.map((src) => (
                  <a
                    key={src.url}
                    href={src.url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-between gap-2 p-3 rounded-xl glass-subpanel hover:border-[#CFE0BE]/50 text-xs text-[#F2F6EE] transition-colors"
                  >
                    <span className="truncate font-medium">{src.title}</span>
                    <ExternalLink className="w-3.5 h-3.5 text-[#CFE0BE] shrink-0" />
                  </a>
                ))}
              </div>
            </div>
          )}

          {results.length === 0 && !searching ? (
            <div className="glass-panel rounded-3xl p-10 text-center space-y-2">
              <p className="font-serif text-xl font-semibold text-[#F2F6EE]">
                Mulai pencarian referensi ilmiah untuk naskah Anda
              </p>
              <p className="text-xs text-[#AFC2B2] max-w-md mx-auto">
                Hasil pencarian terhubung langsung ke OpenAlex Global, Crossref DOI, dan portal jurnal Indonesia terindeks SINTA.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {results.map((item) => {
                const isSaved = savedIds[item.id];
                const fullQuoteToCopy = item.directQuote
                  ? `"${item.directQuote}" ${item.quoteCitation || `(${item.authors.split(/[,;]/)[0]}, ${item.year})`}`
                  : '';
                return (
                  <article
                    key={item.id}
                    className="glass-panel rounded-2xl p-5 space-y-3 animate-glass-enter"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#AFC2B2]">
                          <span className="font-semibold text-[#CFE0BE]">{item.indexSource}</span>
                          {item.sintaRank && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-medium text-[#CFE0BE]">{item.sintaRank}</span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">Tahun {item.year}</span>
                          <span aria-hidden="true">·</span>
                          <span className={item.pages ? 'font-mono tabular-nums text-[#F2F6EE]' : 'text-amber-300'}>
                            {item.pages ? `hlm. ${item.pages}` : 'Data halaman belum tersedia'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className={item.publisherCity ? 'text-[#F2F6EE]' : 'text-[#89A08E]'}>
                            {item.publisherCity ? `Kota: ${item.publisherCity}` : 'Kota penerbit belum tercantum'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {item.citationsCount ?? 0} sitasi
                          </span>
                          {item.isOpenAccess && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-[#CFE0BE] font-medium">Open Access</span>
                            </>
                          )}
                        </div>
                        <h3 className="text-base font-semibold text-[#F2F6EE] leading-snug">
                          {item.title}
                        </h3>
                        <p className="text-xs text-[#AFC2B2]">
                          {item.authors} — <span className="italic">{item.journal}</span>
                          {item.doi ? ` · DOI: ${item.doi}` : ''}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {item.url && (
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noreferrer"
                            className="btn-glass inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-full whitespace-nowrap min-h-[40px]"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            Buka
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleSaveJournal(item)}
                          disabled={isSaved}
                          className="btn-sage inline-flex items-center gap-1.5 px-4 py-2 text-xs rounded-full disabled:opacity-70 whitespace-nowrap cursor-pointer min-h-[40px]"
                        >
                          <BookmarkPlus className="w-3.5 h-3.5" />
                          {isSaved ? 'Tersimpan' : 'Simpan Pustaka'}
                        </button>
                      </div>
                    </div>

                    {item.directQuote ? (
                      <div className="glass-subpanel rounded-xl p-3.5 border border-[#CFE0BE]/25 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#CFE0BE]">
                            <Quote className="w-3.5 h-3.5" />
                            Kutipan Langsung Otomatis (Sumber Terverifikasi)
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleCopyQuote(item.id, fullQuoteToCopy)}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#CFE0BE] hover:underline cursor-pointer"
                          >
                            {copiedQuoteId === item.id ? (
                              <>
                                <Check className="w-3 h-3" />
                                Tersalin
                              </>
                            ) : (
                              <>
                                <ClipboardCopy className="w-3 h-3" />
                                Salin Kutipan Langsung
                              </>
                            )}
                          </button>
                        </div>
                        <p className="text-xs text-[#F2F6EE] italic leading-relaxed">
                          &ldquo;{item.directQuote}&rdquo;{' '}
                          <span className="not-italic font-mono text-[11px] text-[#CFE0BE]">
                            {item.quoteCitation}
                          </span>
                        </p>
                        {!item.pagesVerified && (
                          <p className="text-[11px] text-amber-300/90">
                            Catatan: Nomor halaman belum tersedia pada metadata API sumber, silakan cek PDF artikel asli sebelum menyitir halaman spesifik.
                          </p>
                        )}
                      </div>
                    ) : (
                      <p className="text-xs text-[#AFC2B2] leading-relaxed line-clamp-3">
                        {item.abstractSnippet}
                      </p>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {subView === 'library' && (
        <div className="space-y-6 animate-glass-enter">
          <div className="glass-panel rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-3 text-xs text-[#AFC2B2]">
                <span>
                  Standar Sitasi: <strong className="text-[#F2F6EE]">{citationStyle}</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-[#CFE0BE]">{validCount} Valid</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-amber-300">{issueCount} Perlu Perbaikan</span>
              </div>
              <p className="text-xs text-[#89A08E]">
                Auditor AI memvalidasi kelengkapan penulis, tahun, DOI, volume, dan konsistensi format {citationStyle}.
              </p>
            </div>

            <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
              <button
                type="button"
                onClick={() => {
                  if (!isAuthenticated) {
                    onRequireSignIn();
                    return;
                  }
                  setShowManualForm((v) => !v);
                }}
                className="btn-glass inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-full cursor-pointer whitespace-nowrap min-h-[42px]"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Manual
              </button>

              <button
                type="button"
                onClick={() => void handleRunAudit()}
                disabled={auditing || references.length === 0}
                className="btn-sage inline-flex items-center gap-1.5 px-4 py-2 text-xs rounded-full disabled:opacity-50 cursor-pointer whitespace-nowrap min-h-[42px]"
              >
                {auditing ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    Mengaudit...
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Audit Bebas Eror
                  </>
                )}
              </button>
            </div>
          </div>

          {showManualForm && (
            <form
              onSubmit={handleManualSubmit}
              className="glass-panel rounded-2xl p-5 space-y-4 animate-glass-enter"
            >
              <h3 className="text-sm font-semibold text-[#F2F6EE]">Tambah Referensi Manual</h3>
              <div className="grid sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={manualTitle}
                  onChange={(e) => setManualTitle(e.target.value)}
                  placeholder="Judul Artikel / Buku *"
                  className="glass-input px-3.5 py-2.5 text-base sm:text-xs rounded-xl"
                />
                <input
                  type="text"
                  required
                  value={manualAuthors}
                  onChange={(e) => setManualAuthors(e.target.value)}
                  placeholder="Penulis (misal: Santoso, B., & Wijaya, A.) *"
                  className="glass-input px-3.5 py-2.5 text-base sm:text-xs rounded-xl"
                />
                <input
                  type="text"
                  value={manualJournal}
                  onChange={(e) => setManualJournal(e.target.value)}
                  placeholder="Nama Jurnal / Penerbit"
                  className="glass-input px-3.5 py-2.5 text-base sm:text-xs rounded-xl"
                />
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={manualYear}
                    onChange={(e) => setManualYear(e.target.value)}
                    placeholder="Tahun"
                    className="glass-input px-2.5 py-2.5 text-base sm:text-xs font-mono rounded-xl"
                  />
                  <input
                    type="text"
                    value={manualVolume}
                    onChange={(e) => setManualVolume(e.target.value)}
                    placeholder="Vol."
                    className="glass-input px-2.5 py-2.5 text-base sm:text-xs rounded-xl"
                  />
                  <input
                    type="text"
                    value={manualPages}
                    onChange={(e) => setManualPages(e.target.value)}
                    placeholder="Hal."
                    className="glass-input px-2.5 py-2.5 text-base sm:text-xs rounded-xl"
                  />
                </div>
                <input
                  type="text"
                  value={manualDoi}
                  onChange={(e) => setManualDoi(e.target.value)}
                  placeholder="DOI (opsional, misal: 10.1234/abc)"
                  className="glass-input px-3.5 py-2.5 text-base sm:text-xs rounded-xl"
                />
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={manualPublisherCity}
                    onChange={(e) => setManualPublisherCity(e.target.value)}
                    placeholder="Kota Penerbit"
                    className="glass-input px-2.5 py-2.5 text-base sm:text-xs rounded-xl"
                  />
                  <input
                    type="text"
                    value={manualSinta}
                    onChange={(e) => setManualSinta(e.target.value)}
                    placeholder="SINTA 2"
                    className="glass-input px-2.5 py-2.5 text-base sm:text-xs rounded-xl"
                  />
                  <select
                    value={manualType}
                    onChange={(e) => setManualType(e.target.value as ReferenceSourceType)}
                    className="glass-input px-2.5 py-2.5 text-base sm:text-xs rounded-xl"
                  >
                    <option value="journal" className="bg-[#122218]">Jurnal</option>
                    <option value="conference" className="bg-[#122218]">Prosiding</option>
                    <option value="book" className="bg-[#122218]">Buku</option>
                    <option value="thesis" className="bg-[#122218]">Skripsi/Tesis</option>
                    <option value="website" className="bg-[#122218]">Situs Resmi</option>
                  </select>
                </div>
                <textarea
                  rows={2}
                  value={manualDirectQuote}
                  onChange={(e) => setManualDirectQuote(e.target.value)}
                  placeholder="Kutipan langsung dari artikel (opsional)"
                  className="sm:col-span-2 glass-input px-3.5 py-2 text-base sm:text-xs rounded-xl"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowManualForm(false)}
                  className="px-3 py-2 text-xs text-[#AFC2B2] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="btn-sage px-5 py-2 text-xs rounded-full cursor-pointer min-h-[40px]"
                >
                  Simpan Referensi
                </button>
              </div>
            </form>
          )}

          {auditError && (
            <div className="p-4 rounded-2xl bg-red-950/50 border border-red-400/30 text-sm text-red-200">
              {auditError}
            </div>
          )}

          {auditSummary && (
            <div className="p-4 rounded-2xl bg-[#CFE0BE]/15 border border-[#CFE0BE]/35 text-sm text-[#F2F6EE]">
              <strong className="font-semibold text-[#CFE0BE]">Ringkasan Audit: </strong>
              {auditSummary}
            </div>
          )}

          {references.length === 0 ? (
            <div className="glass-panel rounded-3xl p-10 text-center space-y-2">
              <p className="font-serif text-xl font-semibold text-[#F2F6EE]">Daftar pustaka masih kosong</p>
              <p className="text-xs text-[#AFC2B2]">
                Cari jurnal di tab pencarian atau tambahkan referensi secara manual untuk mulai mengaudit.
              </p>
            </div>
          ) : (
            <div className="glass-panel rounded-2xl divide-y divide-white/10">
              {references.map((ref, idx) => {
                const statusInfo = AUDIT_STATUS_UI[ref.auditStatus] || AUDIT_STATUS_UI.unchecked;
                const StatusIcon = statusInfo.Icon;
                const detail = auditDetailsById[ref.id];
                const formatted = detail?.formattedCitation || formatCitation(ref, citationStyle, idx);

                return (
                  <div key={ref.id} className="p-5 space-y-2">
                    <div className="flex items-start justify-between gap-4">
                      <div className="space-y-1 flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className={`inline-flex items-center gap-1 font-semibold ${statusInfo.textClass}`}>
                            <StatusIcon className="w-3.5 h-3.5" />
                            {statusInfo.label}
                          </span>
                          <span aria-hidden="true" className="text-white/25">·</span>
                          <span className="text-[#AFC2B2] capitalize">{ref.sourceType}</span>
                          {ref.publisherCity && (
                            <>
                              <span aria-hidden="true" className="text-white/25">·</span>
                              <span className="text-[#AFC2B2]">Kota: {ref.publisherCity}</span>
                            </>
                          )}
                          {ref.pages ? (
                            <>
                              <span aria-hidden="true" className="text-white/25">·</span>
                              <span className="font-mono text-[#AFC2B2]">hlm. {ref.pages}</span>
                            </>
                          ) : null}
                        </div>
                        <p className="text-sm text-[#F2F6EE] leading-relaxed font-serif">{formatted}</p>
                        {ref.directQuote && (
                          <div className="text-xs text-[#D6E3D2] bg-white/4 border border-white/10 rounded-lg px-3 py-2 flex items-start justify-between gap-2">
                            <span className="italic">
                              &ldquo;{ref.directQuote}&rdquo; ({ref.authors.split(/[,;]/)[0]}, {ref.year}
                              {ref.pages ? `, hlm. ${ref.pages}` : ', hlm. [belum tersedia]'})
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                void handleCopyQuote(
                                  ref.id,
                                  `"${ref.directQuote}" (${ref.authors.split(/[,;]/)[0]}, ${ref.year}${
                                    ref.pages ? `, hlm. ${ref.pages}` : ''
                                  })`
                                )
                              }
                              className="text-[11px] font-semibold text-[#CFE0BE] hover:underline shrink-0 cursor-pointer"
                            >
                              {copiedQuoteId === ref.id ? 'Tersalin' : 'Salin'}
                            </button>
                          </div>
                        )}
                        {ref.auditNotes && (
                          <p className="text-xs text-[#AFC2B2]">{ref.auditNotes}</p>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => activeThesis && void onDeleteReference(activeThesis.id, ref.id)}
                        className="p-2 text-[#AFC2B2] hover:text-red-300 rounded-lg hover:bg-red-950/40 cursor-pointer shrink-0 min-h-[40px] min-w-[40px] flex items-center justify-center"
                        aria-label="Hapus referensi"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
