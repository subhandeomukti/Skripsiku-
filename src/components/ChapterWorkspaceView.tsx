import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ClipboardCopy,
  Edit3,
  FilePlus2,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { getDocLabel, getDocOrder, getTemplateById } from '../data/campusTemplates';
import type {
  ChapterKey,
  ChapterStatus,
  CustomTemplateDoc,
  DocType,
  JournalSearchResult,
  ReferenceMode,
  Thesis,
  ThesisChapter,
  ThesisReference,
} from '../types/thesis';
import { countWords } from '../utils/citationFormatter';

interface ChapterWorkspaceViewProps {
  theses: Thesis[];
  activeThesis: Thesis;
  chapters: Record<string, ThesisChapter>;
  references: ThesisReference[];
  customTemplates: CustomTemplateDoc[];
  saveState: 'idle' | 'saving' | 'saved' | 'error';
  onSelectThesis: (id: string) => void;
  onOpenNewThesisModal: () => void;
  onOpenEditThesisModal: () => void;
  onSaveChapter: (
    thesisId: string,
    chapterKey: ChapterKey,
    content: string,
    notes?: string,
    footnotesText?: string
  ) => void;
  onChangeChapterStatus: (thesisId: string, chapterKey: ChapterKey, status: ChapterStatus) => Promise<void>;
  onUpdateAbstractKeywords: (thesisId: string, keywords: string) => Promise<void>;
  onUpdateReferenceMode: (thesisId: string, mode: ReferenceMode) => Promise<void>;
  onAutoGenerateMakalah?: (
    thesisId: string,
    input: {
      docType?: DocType;
      abstractKeywords?: string;
      sections: Partial<Record<ChapterKey, string>>;
      footnotesBySection?: Partial<Record<ChapterKey, string>>;
      newReferences?: Array<
        Omit<ThesisReference, 'id' | 'thesisId' | 'ownerId' | 'createdAt' | 'updatedAt'>
      >;
    }
  ) => Promise<void>;
  initialStudioTab?: 'paraphrase' | 'assist' | 'guideline';
}

const STATUS_META: Record<ChapterStatus, { label: string; colorClass: string }> = {
  draft: { label: 'Draf', colorClass: 'text-[#AFC2B2]' },
  review: { label: 'Tinjau', colorClass: 'text-amber-300' },
  final: { label: 'Final', colorClass: 'text-[#CFE0BE]' },
};

function formatQuickInTextCitation(
  ref: ThesisReference,
  citationStyle: Thesis['citationStyle'],
  refIndex: number
): string {
  if (citationStyle === 'IEEE') {
    return `[${refIndex + 1}]`;
  }
  const firstAuthor = (ref.authors || 'Penulis').split(/[,;&]/)[0]?.trim().split(/\s+/)[0] || 'Penulis';
  const year = ref.year || 'n.d.';
  return `(${firstAuthor}, ${year})`;
}

function formatQuickFootnoteLine(ref: ThesisReference, num: number): string {
  const parts = [
    ref.authors || 'Penulis',
    `"${ref.title}"`,
    ref.journal || '',
    ref.volume ? `Vol. ${ref.volume}` : '',
    ref.year ? `(${ref.year})` : '',
    ref.pages ? `hlm. ${ref.pages}` : '',
  ].filter(Boolean);
  return `[${num}] ${parts.join(', ')}.`;
}

function getNextFootnoteNumber(content: string, footnotesText: string): number {
  const used = new Set<number>();
  for (const m of content.matchAll(/\[\^(\d+)\]/g)) {
    used.add(Number(m[1]));
  }
  for (const m of footnotesText.matchAll(/^\[(\d+)\]/gm)) {
    used.add(Number(m[1]));
  }
  let n = 1;
  while (used.has(n)) n += 1;
  return n;
}

export function ChapterWorkspaceView({
  theses,
  activeThesis,
  chapters,
  references,
  customTemplates,
  saveState,
  onSelectThesis,
  onOpenNewThesisModal,
  onOpenEditThesisModal,
  onSaveChapter,
  onChangeChapterStatus,
  onUpdateAbstractKeywords,
  onUpdateReferenceMode,
  onAutoGenerateMakalah,
  initialStudioTab,
}: ChapterWorkspaceViewProps) {
  const docType = activeThesis.docType || 'skripsi';
  const referenceMode: ReferenceMode = activeThesis.referenceMode || 'sitasi';
  const docOrder = useMemo(() => getDocOrder(docType), [docType]);

  const [activeChapterKey, setActiveChapterKey] = useState<ChapterKey>('bab1');
  const resolvedChapterKey: ChapterKey = docOrder.includes(activeChapterKey)
    ? activeChapterKey
    : docOrder[0];

  const [mobilePane, setMobilePane] = useState<'chapters' | 'editor' | 'studio'>('editor');
  const [studioTab, setStudioTab] = useState<'paraphrase' | 'assist' | 'guideline'>(
    initialStudioTab || 'paraphrase'
  );

  useEffect(() => {
    if (initialStudioTab) {
      setStudioTab(initialStudioTab);
    }
  }, [initialStudioTab]);
  const [fontMode, setFontMode] = useState<'serif' | 'sans'>('sans');
  const [keywordsInput, setKeywordsInput] = useState(activeThesis.abstractKeywords || '');
  const [selectedRefId, setSelectedRefId] = useState<string>('');
  const editorRef = useRef<HTMLTextAreaElement | null>(null);

  // Paraphrase AI state
  const [paraphraseInput, setParaphraseInput] = useState('');
  const [paraphraseMode, setParaphraseMode] = useState<
    'akademik_formal' | 'ringkas_padat' | 'elaborasi_mendalam' | 'sitasi_aman'
  >('akademik_formal');
  const [preserveCitations, setPreserveCitations] = useState(true);
  const [paraphraseLoading, setParaphraseLoading] = useState(false);
  const [paraphraseError, setParaphraseError] = useState<string | null>(null);
  const [paraphraseResult, setParaphraseResult] = useState<{
    paraphrasedText: string;
    estimatedOriginalityGain: number;
    transformations: string[];
    academicNote: string;
  } | null>(null);
  const [copiedParaphrase, setCopiedParaphrase] = useState(false);

  // Chapter Assist AI state
  const [assistPromptNote, setAssistPromptNote] = useState('');
  const [assistLoading, setAssistLoading] = useState(false);
  const [assistError, setAssistError] = useState<string | null>(null);
  const [assistResult, setAssistResult] = useState<{
    suggestedContent: string;
    suggestedFootnotes?: string;
    advisorNotes: string[];
  } | null>(null);
  const [makalahAutoLoading, setMakalahAutoLoading] = useState(false);
  const [makalahAutoStatus, setMakalahAutoStatus] = useState<string | null>(null);
  const [makalahAutoError, setMakalahAutoError] = useState<string | null>(null);

  useEffect(() => {
    setKeywordsInput(activeThesis.abstractKeywords || '');
    setSelectedRefId('');
    setParaphraseResult(null);
    setParaphraseError(null);
    setAssistResult(null);
    setAssistError(null);
  }, [activeThesis.id, activeThesis.abstractKeywords]);

  const template = useMemo(
    () => getTemplateById(activeThesis.templateId, customTemplates),
    [activeThesis.templateId, customTemplates]
  );
  const activeChapter = chapters[resolvedChapterKey];
  const chapterContent = activeChapter?.content ?? '';
  const chapterFootnotes = activeChapter?.footnotesText ?? '';
  const currentWords = countWords(chapterContent);
  const targetWords =
    docType === 'makalah' || docType === 'jurnal'
      ? Math.max(200, Math.round(template.chapterGuidelines[resolvedChapterKey].targetWords * 0.4))
      : template.chapterGuidelines[resolvedChapterKey].targetWords;
  const totalWords = docOrder.reduce((sum, key) => sum + (chapters[key]?.wordCount || 0), 0);

  const insertMarkerIntoEditor = (marker: string, nextFootnotes?: string) => {
    const el = editorRef.current;
    let updatedContent: string;
    if (el && typeof el.selectionStart === 'number') {
      const start = el.selectionStart;
      const end = el.selectionEnd ?? start;
      updatedContent =
        chapterContent.slice(0, start) + marker + chapterContent.slice(end);
    } else {
      updatedContent = chapterContent ? `${chapterContent}${marker}` : marker;
    }
    onSaveChapter(
      activeThesis.id,
      resolvedChapterKey,
      updatedContent,
      undefined,
      nextFootnotes !== undefined ? nextFootnotes : chapterFootnotes
    );
  };

  const handleInsertReferenceOrFootnote = () => {
    const chosenIdx = references.findIndex((r) => r.id === selectedRefId);
    const chosenRef = chosenIdx >= 0 ? references[chosenIdx] : references[0];

    if (referenceMode === 'sitasi') {
      const snippet = chosenRef
        ? ` ${formatQuickInTextCitation(chosenRef, activeThesis.citationStyle, chosenIdx >= 0 ? chosenIdx : 0)}`
        : ' (Penulis, Tahun)';
      insertMarkerIntoEditor(snippet);
      return;
    }

    const nextNum = getNextFootnoteNumber(chapterContent, chapterFootnotes);
    const marker = `[^${nextNum}]`;
    const footnoteEntry = chosenRef
      ? formatQuickFootnoteLine(chosenRef, nextNum)
      : `[${nextNum}] Tulis sumber catatan kaki (Penulis, Judul, Penerbit/Jurnal, Tahun, hlm.).`;
    const updatedFootnotes = chapterFootnotes.trim()
      ? `${chapterFootnotes.trim()}\n${footnoteEntry}`
      : footnoteEntry;
    insertMarkerIntoEditor(marker, updatedFootnotes);
  };

  const handleLoadFromChapter = () => {
    if (!chapterContent.trim()) return;
    setParaphraseInput(chapterContent.slice(0, 6000));
    setParaphraseError(null);
  };

  const safeFetchJson = async <T,>(url: string, body: Record<string, unknown>, fallbackErr: string): Promise<T> => {
    for (let attempt = 0; attempt < 2; attempt++) {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const rawText = await res.text();
      let parsed: T & { error?: string };
      try {
        parsed = (rawText ? JSON.parse(rawText) : {}) as T & { error?: string };
      } catch {
        const isTimeout = res.status === 504 || rawText.includes('upstream');
        if (isTimeout && attempt === 0) continue;
        throw new Error(
          isTimeout ? 'Server AI sedang sibuk (timeout). Silakan ketuk tombol sekali lagi.' : fallbackErr
        );
      }
      if (!res.ok) {
        if ((res.status === 504 || res.status === 503) && attempt === 0) continue;
        throw new Error(parsed.error || fallbackErr);
      }
      return parsed;
    }
    throw new Error(fallbackErr);
  };

  const handleAutoGenerateFullMakalah = async () => {
    if (!onAutoGenerateMakalah || !activeThesis) return;
    setMakalahAutoLoading(true);
    setMakalahAutoError(null);
    setMakalahAutoStatus('1/2 Memverifikasi referensi SINTA & DOI aktif...');
    try {
      const basePayload = {
        topic: activeThesis.title,
        docType,
        templateName: template.name,
        sectionGuide: template.sectionGuide || '',
        citationStyle: activeThesis.citationStyle,
        referenceMode,
        authorName: activeThesis.authorName,
        university: activeThesis.university,
        advisor1: activeThesis.advisor1 || '',
        subtitle: activeThesis.subtitle || '',
        yearFrom: '2020',
      };

      const refsData = await safeFetchJson<{ references?: JournalSearchResult[] }>(
        '/api/ai/generate-sinta-paper',
        { ...basePayload, step: 'refs' },
        'Gagal mengambil referensi SINTA & DOI.'
      );
      const rawRefs: JournalSearchResult[] = Array.isArray(refsData.references)
        ? refsData.references
        : [];

      setMakalahAutoStatus(
        docType === 'makalah'
          ? `2/2 Menyusun Kata Pengantar, Daftar Isi & Bab I–III (${rawRefs.length} DOI aktif)...`
          : `2/2 Menyusun Abstrak hingga Kesimpulan Jurnal (${rawRefs.length} DOI aktif)...`
      );
      const [introData, theoryData, closingData] = await Promise.all([
        safeFetchJson<{
          abstractKeywords?: string;
          sections?: Partial<Record<ChapterKey, string>>;
          footnotesBySection?: Partial<Record<ChapterKey, string>>;
        }>(
          '/api/ai/generate-sinta-paper',
          { ...basePayload, step: 'intro', references: rawRefs },
          docType === 'makalah'
            ? 'Gagal menyusun kata pengantar & pendahuluan.'
            : 'Gagal menyusun abstrak & pendahuluan.'
        ),
        safeFetchJson<{
          sections?: Partial<Record<ChapterKey, string>>;
          footnotesBySection?: Partial<Record<ChapterKey, string>>;
        }>(
          '/api/ai/generate-sinta-paper',
          { ...basePayload, step: 'theory', references: rawRefs },
          'Gagal menyusun pembahasan naskah.'
        ),
        safeFetchJson<{
          sections?: Partial<Record<ChapterKey, string>>;
          footnotesBySection?: Partial<Record<ChapterKey, string>>;
        }>(
          '/api/ai/generate-sinta-paper',
          { ...basePayload, step: 'closing', references: rawRefs },
          'Gagal menyusun penutup naskah.'
        ),
      ]);

      const sectionsMap: Partial<Record<ChapterKey, string>> =
        docType === 'makalah'
          ? {
              kata_pengantar: introData.sections?.kata_pengantar || '',
              daftar_isi: introData.sections?.daftar_isi || '',
              bab1: introData.sections?.bab1 || '',
              bab2: theoryData.sections?.bab2 || '',
              bab5: closingData.sections?.bab5 || '',
            }
          : {
              abstrak: introData.sections?.abstrak || '',
              bab1: introData.sections?.bab1 || '',
              bab2: theoryData.sections?.bab2 || '',
              bab3: closingData.sections?.bab3 || '',
              bab5: closingData.sections?.bab5 || '',
            };

      const footnotesMap: Partial<Record<ChapterKey, string>> =
        docType === 'makalah'
          ? {
              kata_pengantar: '',
              daftar_isi: '',
              bab1: introData.footnotesBySection?.bab1 || '',
              bab2: theoryData.footnotesBySection?.bab2 || '',
              bab5: closingData.footnotesBySection?.bab5 || '',
            }
          : {
              abstrak: introData.footnotesBySection?.abstrak || '',
              bab1: introData.footnotesBySection?.bab1 || '',
              bab2: theoryData.footnotesBySection?.bab2 || '',
              bab3: closingData.footnotesBySection?.bab3 || '',
              bab5: closingData.footnotesBySection?.bab5 || '',
            };

      await onAutoGenerateMakalah(activeThesis.id, {
        docType,
        abstractKeywords: docType === 'makalah' ? undefined : introData.abstractKeywords || '',
        sections: sectionsMap,
        footnotesBySection: footnotesMap,
        newReferences:
          references.length === 0
            ? rawRefs.map((r) => ({
                title: r.title,
                authors: r.authors,
                year: r.year || '2024',
                journal: r.journal || '',
                volume: r.volume || '',
                issue: r.issue || '',
                pages: r.pages || '',
                doi: r.doi || '',
                url: r.url || (r.doi ? `https://doi.org/${r.doi}` : ''),
                publisherCity: r.publisherCity || '',
                directQuote: r.directQuote || '',
                sintaRank: (r.sintaRank || 'SINTA · DOI Aktif').slice(0, 32),
                sourceType: 'journal' as const,
                auditStatus: 'valid' as const,
                auditNotes: r.doi
                  ? `Terverifikasi DOI aktif (https://doi.org/${r.doi}) dari basis data ilmiah.`
                  : 'Referensi terverifikasi otomatis dari basis data SINTA / OpenAlex.',
              }))
            : undefined,
      });
    } catch (err) {
      setMakalahAutoError(
        err instanceof Error ? err.message : 'Gagal menyusun pembahasan otomatis.'
      );
    } finally {
      setMakalahAutoLoading(false);
      setMakalahAutoStatus(null);
    }
  };

  const handleRunParaphrase = async () => {
    if (paraphraseInput.trim().length < 15) {
      setParaphraseError('Masukkan minimal 15 karakter teks untuk diparafrase.');
      return;
    }
    setParaphraseLoading(true);
    setParaphraseError(null);
    try {
      const data = await safeFetchJson<{
        paraphrasedText: string;
        estimatedOriginalityGain: number;
        transformations: string[];
        academicNote: string;
      }>(
        '/api/ai/paraphrase',
        {
          text: paraphraseInput,
          mode: paraphraseMode,
          preserveCitations,
        },
        'Gagal memproses parafrase.'
      );
      setParaphraseResult(data);
    } catch (err) {
      setParaphraseError(err instanceof Error ? err.message : 'Terjadi kesalahan saat memparafrase.');
    } finally {
      setParaphraseLoading(false);
    }
  };

  const handleInsertParaphrase = () => {
    if (!paraphraseResult?.paraphrasedText) return;
    const updated = chapterContent.trim()
      ? `${chapterContent.trim()}\n\n${paraphraseResult.paraphrasedText}`
      : paraphraseResult.paraphrasedText;
    onSaveChapter(activeThesis.id, resolvedChapterKey, updated);
  };

  const handleRunAssist = async (action: string) => {
    setAssistLoading(true);
    setAssistError(null);
    try {
      const data = await safeFetchJson<{
        suggestedContent: string;
        suggestedFootnotes?: string;
        advisorNotes: string[];
      }>(
        '/api/ai/chapter-assist',
        {
          action,
          chapterKey: resolvedChapterKey,
          chapterTitle: getDocLabel(docType, resolvedChapterKey),
          thesisTitle: activeThesis.title,
          templateName: template.name,
          existingContent: chapterContent,
          promptNote: assistPromptNote,
          docType,
          referenceMode,
        },
        'Gagal menghubungi asisten bab.'
      );
      setAssistResult(data);
    } catch (err) {
      setAssistError(err instanceof Error ? err.message : 'Gagal memproses asisten penulisan.');
    } finally {
      setAssistLoading(false);
    }
  };

  const handleAppendAssist = () => {
    if (!assistResult?.suggestedContent) return;
    const updated = chapterContent.trim()
      ? `${chapterContent.trim()}\n\n${assistResult.suggestedContent}`
      : assistResult.suggestedContent;
    const nextFootnotes =
      referenceMode === 'catatan_kaki' && assistResult.suggestedFootnotes?.trim()
        ? chapterFootnotes.trim()
          ? `${chapterFootnotes.trim()}\n${assistResult.suggestedFootnotes.trim()}`
          : assistResult.suggestedFootnotes.trim()
        : undefined;
    onSaveChapter(activeThesis.id, resolvedChapterKey, updated, undefined, nextFootnotes);
  };

  const handleCopyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedParaphrase(true);
      setTimeout(() => setCopiedParaphrase(false), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const activeLabel = getDocLabel(docType, resolvedChapterKey);

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-3 sm:py-5 space-y-4 overflow-x-clip">
      {/* Mobile-only Android/iOS Ergonomic Pane Switcher (>= 44px touch targets) */}
      <div className="lg:hidden grid grid-cols-3 gap-1 p-1 glass-panel rounded-2xl text-xs">
        <button
          type="button"
          onClick={() => setMobilePane('chapters')}
          className={`min-h-[44px] px-2 rounded-xl font-semibold transition-all cursor-pointer ${
            mobilePane === 'chapters' ? 'bg-[#CFE0BE] text-[#0E1E14]' : 'text-[#AFC2B2]'
          }`}
        >
          Daftar Bab
        </button>
        <button
          type="button"
          onClick={() => setMobilePane('editor')}
          className={`min-h-[44px] px-2 rounded-xl font-semibold transition-all cursor-pointer ${
            mobilePane === 'editor' ? 'bg-[#CFE0BE] text-[#0E1E14]' : 'text-[#AFC2B2]'
          }`}
        >
          Tulis Naskah
        </button>
        <button
          type="button"
          onClick={() => setMobilePane('studio')}
          className={`min-h-[44px] px-2 rounded-xl font-semibold transition-all cursor-pointer ${
            mobilePane === 'studio' ? 'bg-[#CFE0BE] text-[#0E1E14]' : 'text-[#AFC2B2]'
          }`}
        >
          Studio AI
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Rail: Document Selector & Chapter Navigation */}
        <aside
          className={`lg:col-span-3 min-w-0 w-full glass-panel rounded-2xl p-4 space-y-5 animate-glass-enter ${
            mobilePane === 'chapters' ? 'block' : 'hidden lg:block'
          }`}
        >
          <div className="space-y-2.5 border-b border-white/10 pb-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#AFC2B2]">
                {docType === 'makalah'
                  ? 'Makalah Aktif'
                  : docType === 'jurnal'
                  ? 'Artikel Jurnal Aktif'
                  : 'Naskah Skripsi Aktif'}
              </span>
              <button
                type="button"
                onClick={onOpenNewThesisModal}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#CFE0BE] hover:underline cursor-pointer min-h-[32px]"
              >
                <FilePlus2 className="w-3.5 h-3.5" />
                Baru
              </button>
            </div>

            {theses.length > 1 ? (
              <select
                value={activeThesis.id}
                onChange={(e) => onSelectThesis(e.target.value)}
                className="glass-input w-full px-3 py-2 text-base sm:text-xs font-medium rounded-xl"
              >
                {theses.map((t) => (
                  <option key={t.id} value={t.id} className="bg-[#122218] text-[#F2F6EE]">
                    {t.docType === 'makalah'
                      ? '[Makalah] '
                      : t.docType === 'jurnal'
                      ? '[Jurnal] '
                      : '[Skripsi] '}
                    {t.title}
                  </option>
                ))}
              </select>
            ) : (
              <p className="font-serif text-lg font-semibold text-[#F2F6EE] line-clamp-2 leading-snug">
                {activeThesis.title}
              </p>
            )}

            <div className="flex items-center justify-between text-xs text-[#AFC2B2] pt-1">
              <span>
                {docType === 'makalah' ? 'Makalah' : docType === 'jurnal' ? 'Jurnal' : 'Skripsi'} ·{' '}
                {template.shortName} · {activeThesis.citationStyle}
              </span>
              <button
                type="button"
                onClick={onOpenEditThesisModal}
                className="inline-flex items-center gap-1 text-[#CFE0BE] hover:underline cursor-pointer min-h-[32px]"
              >
                <Edit3 className="w-3 h-3" />
                Edit Sampul
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between px-1 pb-1">
              <span className="text-xs font-semibold text-[#AFC2B2]">
                {docType === 'makalah'
                  ? 'Struktur Makalah'
                  : docType === 'jurnal'
                  ? 'Struktur Jurnal'
                  : 'Struktur Bab'}
              </span>
              <span className="text-xs font-mono tabular-nums text-[#89A08E]">
                {totalWords.toLocaleString('id-ID')} kata total
              </span>
            </div>

            {docOrder.map((key) => {
              const ch = chapters[key];
              const isSelected = key === resolvedChapterKey;
              const status: ChapterStatus = ch?.status || 'draft';
              const words = ch?.wordCount || 0;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setActiveChapterKey(key);
                    setAssistResult(null);
                    setAssistError(null);
                    setParaphraseError(null);
                    setMobilePane('editor');
                  }}
                  className={`w-full text-left px-3.5 py-2.5 rounded-xl border transition-all duration-150 cursor-pointer min-h-[48px] ${
                    isSelected
                      ? 'bg-[#CFE0BE]/15 border-[#CFE0BE]/45 text-[#F2F6EE]'
                      : 'bg-white/4 border-transparent hover:bg-white/8 text-[#D6E3D2]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold truncate">
                      {getDocLabel(docType, key)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-xs mt-1">
                    <span className="font-mono tabular-nums text-[#89A08E]">
                      {words.toLocaleString('id-ID')} kata
                    </span>
                    <span aria-hidden="true" className="text-white/20">
                      ·
                    </span>
                    <span className={`font-medium ${STATUS_META[status].colorClass}`}>
                      {STATUS_META[status].label}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Center Sheet: Manuscript Editor (Centered 6-column proportion) */}
        <section
          className={`lg:col-span-6 min-w-0 w-full glass-panel rounded-2xl flex flex-col animate-glass-enter ${
            mobilePane === 'editor' ? 'flex' : 'hidden lg:flex'
          }`}
        >
          <div className="px-4 sm:px-5 py-4 border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-serif text-xl font-semibold text-[#F2F6EE]">{activeLabel}</h2>
              <div className="flex items-center gap-2 text-xs text-[#AFC2B2] mt-0.5">
                <span className="font-mono tabular-nums">
                  {currentWords.toLocaleString('id-ID')} / {targetWords.toLocaleString('id-ID')} kata
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {saveState === 'saving'
                    ? 'Menyimpan...'
                    : saveState === 'saved'
                    ? 'Tersimpan otomatis'
                    : saveState === 'error'
                    ? 'Gagal menyimpan'
                    : 'Siap disunting'}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <div className="flex items-center glass-subpanel p-0.5 rounded-xl text-xs">
                <button
                  type="button"
                  onClick={() => void onUpdateReferenceMode(activeThesis.id, 'sitasi')}
                  className={`px-2.5 py-1.5 rounded-lg font-medium cursor-pointer min-h-[36px] ${
                    referenceMode === 'sitasi' ? 'bg-[#CFE0BE] text-[#0E1E14]' : 'text-[#AFC2B2]'
                  }`}
                >
                  Sitasi Saja
                </button>
                <button
                  type="button"
                  onClick={() => void onUpdateReferenceMode(activeThesis.id, 'catatan_kaki')}
                  className={`px-2.5 py-1.5 rounded-lg font-medium cursor-pointer min-h-[36px] ${
                    referenceMode === 'catatan_kaki'
                      ? 'bg-[#CFE0BE] text-[#0E1E14]'
                      : 'text-[#AFC2B2]'
                  }`}
                >
                  Catatan Kaki
                </button>
              </div>

              <div className="flex items-center glass-subpanel p-0.5 rounded-xl text-xs">
                <button
                  type="button"
                  onClick={() => setFontMode('serif')}
                  className={`px-2.5 py-1.5 rounded-lg font-medium cursor-pointer min-h-[36px] ${
                    fontMode === 'serif' ? 'bg-[#CFE0BE] text-[#0E1E14]' : 'text-[#AFC2B2]'
                  }`}
                >
                  Serif
                </button>
                <button
                  type="button"
                  onClick={() => setFontMode('sans')}
                  className={`px-2.5 py-1.5 rounded-lg font-medium cursor-pointer min-h-[36px] ${
                    fontMode === 'sans' ? 'bg-[#CFE0BE] text-[#0E1E14]' : 'text-[#AFC2B2]'
                  }`}
                >
                  Sans
                </button>
              </div>

              <select
                value={activeChapter?.status || 'draft'}
                onChange={(e) =>
                  void onChangeChapterStatus(
                    activeThesis.id,
                    resolvedChapterKey,
                    e.target.value as ChapterStatus
                  )
                }
                aria-label="Status bab"
                className="glass-input px-2.5 py-1.5 text-base sm:text-xs font-medium rounded-xl min-h-[38px]"
              >
                <option value="draft" className="bg-[#122218] text-[#F2F6EE]">Status: Draf</option>
                <option value="review" className="bg-[#122218] text-[#F2F6EE]">Status: Tinjau</option>
                <option value="final" className="bg-[#122218] text-[#F2F6EE]">Status: Final</option>
              </select>
            </div>
          </div>

          {resolvedChapterKey === 'abstrak' && (
            <div className="px-4 sm:px-5 py-3 bg-white/4 border-b border-white/10 flex flex-col sm:flex-row sm:items-center gap-2">
              <label className="text-xs font-semibold text-[#D6E3D2] shrink-0">Kata Kunci:</label>
              <input
                type="text"
                maxLength={300}
                value={keywordsInput}
                onChange={(e) => setKeywordsInput(e.target.value)}
                onBlur={() => void onUpdateAbstractKeywords(activeThesis.id, keywordsInput)}
                placeholder="Contoh: sistem informasi, literasi digital, SINTA"
                className="glass-input flex-1 px-3 py-1.5 text-base sm:text-xs rounded-lg"
              />
            </div>
          )}

          {/* Quick Citation / Footnote Insertion Bar */}
          <div className="px-4 sm:px-5 py-2.5 bg-white/3 border-b border-white/10 flex flex-col sm:flex-row sm:items-center gap-2">
            <select
              value={selectedRefId}
              onChange={(e) => setSelectedRefId(e.target.value)}
              className="glass-input w-full sm:flex-1 min-w-0 px-2.5 py-2 text-base sm:text-xs rounded-xl truncate"
            >
              <option value="" className="bg-[#122218] text-[#F2F6EE]">
                {references.length > 0
                  ? 'Pilih pustaka tersimpan...'
                  : 'Sisipkan template rujukan'}
              </option>
              {references.map((r) => (
                <option key={r.id} value={r.id} className="bg-[#122218] text-[#F2F6EE]">
                  {r.authors.split(',')[0]} ({r.year}) — {r.title.slice(0, 42)}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleInsertReferenceOrFootnote}
              className="btn-sage inline-flex items-center justify-center gap-1 px-3.5 py-2 text-xs rounded-full whitespace-nowrap cursor-pointer min-h-[40px] shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>
                {referenceMode === 'catatan_kaki' ? 'Sisipkan Catatan Kaki' : 'Sisipkan Sitasi'}
              </span>
            </button>
          </div>

          <div className="p-4 sm:p-5 space-y-4">
            {(docType === 'makalah' || docType === 'jurnal') &&
              currentWords < 15 &&
              onAutoGenerateMakalah && (
              <div className="glass-subpanel rounded-2xl p-4 border border-[#A8E879]/35 space-y-2.5">
                <div className="text-xs sm:text-sm font-semibold text-[#F2F6EE] flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-[#A8E879]" />
                  <span>
                    {docType === 'makalah'
                      ? 'Susun Isi Makalah Otomatis (Tanpa Abstrak + DOI Aktif)'
                      : 'Susun Artikel Jurnal Otomatis (Abstrak + SINTA DOI Aktif)'}
                  </span>
                </div>
                <p className="text-[11px] text-[#AFC2B2] leading-relaxed">
                  {docType === 'makalah'
                    ? 'Bagian ini masih kosong. Ketuk tombol di bawah untuk langsung menyusun Kata Pengantar, Daftar Isi, Bab I–III Pembahasan lengkap (termasuk Penelitian Terdahulu & Rekomendasi Penelitian Relevan) tanpa Abstrak dengan referensi DOI terverifikasi.'
                    : 'Bagian ini masih kosong. Ketuk tombol di bawah untuk langsung mengisi Abstrak hingga Kesimpulan dengan bahasa manusia alami dan referensi DOI terverifikasi.'}
                </p>
                {makalahAutoError && (
                  <div className="p-2.5 rounded-xl bg-red-950/50 border border-red-400/30 text-xs text-red-200">
                    {makalahAutoError}
                  </div>
                )}
                <button
                  type="button"
                  disabled={makalahAutoLoading}
                  onClick={() => void handleAutoGenerateFullMakalah()}
                  className="btn-sage w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full text-xs font-semibold disabled:opacity-60 cursor-pointer min-h-[42px]"
                >
                  {makalahAutoLoading ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>{makalahAutoStatus || 'Menyusun pembahasan...'}</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>
                        {docType === 'makalah'
                          ? 'Susun Kata Pengantar – Bab III Otomatis'
                          : 'Isi Otomatis Seluruh Bagian Jurnal & DOI'}
                      </span>
                    </>
                  )}
                </button>
              </div>
            )}

            <textarea
              ref={editorRef}
              value={chapterContent}
              onChange={(e) => onSaveChapter(activeThesis.id, resolvedChapterKey, e.target.value)}
              rows={referenceMode === 'catatan_kaki' ? 14 : 18}
              placeholder={`Mulai menulis ${activeLabel} di sini...${
                referenceMode === 'catatan_kaki'
                  ? ' Gunakan penanda [^1], [^2] untuk catatan kaki otomatis di Word.'
                  : ''
              }`}
              className={`w-full min-h-[300px] sm:min-h-[440px] resize-y bg-transparent text-base sm:text-[15px] leading-[1.8] text-[#F2F6EE] placeholder:text-[#7B9480] focus:outline-none ${
                fontMode === 'serif' ? 'font-serif text-[18px]' : 'font-sans'
              }`}
            />

            {referenceMode === 'catatan_kaki' && (
              <div className="pt-3 border-t border-white/10 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-[#CFE0BE]">
                    Catatan Kaki Bagian Ini (Footnote Word Otomatis)
                  </label>
                  <span className="text-[11px] font-mono text-[#89A08E]">Format: [1] Sumber...</span>
                </div>
                <textarea
                  rows={4}
                  value={chapterFootnotes}
                  onChange={(e) =>
                    onSaveChapter(
                      activeThesis.id,
                      resolvedChapterKey,
                      chapterContent,
                      undefined,
                      e.target.value
                    )
                  }
                  placeholder="[1] Soekanto, Soerjono, Pengantar Penelitian Hukum, UI Press (2019), hlm. 45."
                  className="glass-input w-full px-3.5 py-2.5 text-base sm:text-xs leading-relaxed rounded-xl"
                />
              </div>
            )}
          </div>
        </section>

        {/* Right Studio Panel: Anti-Plagiarism Paraphraser, Chapter AI & Campus Guidelines */}
        <aside
          className={`lg:col-span-3 min-w-0 w-full glass-panel rounded-2xl p-4 space-y-4 animate-glass-enter ${
            mobilePane === 'studio' ? 'block' : 'hidden lg:block'
          }`}
        >
          <div className="grid grid-cols-3 gap-1 p-1 glass-subpanel rounded-xl text-xs">
            <button
              type="button"
              onClick={() => setStudioTab('paraphrase')}
              className={`py-2 px-2 rounded-lg font-medium transition-colors whitespace-nowrap truncate cursor-pointer min-h-[40px] ${
                studioTab === 'paraphrase'
                  ? 'bg-[#CFE0BE] text-[#0E1E14] font-semibold'
                  : 'text-[#AFC2B2] hover:text-[#F2F6EE]'
              }`}
            >
              Parafrase AI
            </button>
            <button
              type="button"
              onClick={() => setStudioTab('assist')}
              className={`py-2 px-2 rounded-lg font-medium transition-colors whitespace-nowrap truncate cursor-pointer min-h-[40px] ${
                studioTab === 'assist'
                  ? 'bg-[#CFE0BE] text-[#0E1E14] font-semibold'
                  : 'text-[#AFC2B2] hover:text-[#F2F6EE]'
              }`}
            >
              Asisten {docType === 'makalah' ? 'Makalah' : docType === 'jurnal' ? 'Jurnal' : 'Bab'}
            </button>
            <button
              type="button"
              onClick={() => setStudioTab('guideline')}
              className={`py-2 px-2 rounded-lg font-medium transition-colors whitespace-nowrap truncate cursor-pointer min-h-[40px] ${
                studioTab === 'guideline'
                  ? 'bg-[#CFE0BE] text-[#0E1E14] font-semibold'
                  : 'text-[#AFC2B2] hover:text-[#F2F6EE]'
              }`}
            >
              Pedoman
            </button>
          </div>

          {studioTab === 'paraphrase' && (
            <div className="space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-sm font-semibold text-[#F2F6EE]">
                  <ShieldCheck className="w-4 h-4 text-[#CFE0BE]" />
                  <span>Parafrase Anti-Plagiasi</span>
                </div>
                <button
                  type="button"
                  onClick={handleLoadFromChapter}
                  className="text-xs font-medium text-[#CFE0BE] hover:underline cursor-pointer"
                >
                  Ambil dari Bagian Aktif
                </button>
              </div>

              <textarea
                rows={5}
                value={paraphraseInput}
                onChange={(e) => setParaphraseInput(e.target.value)}
                placeholder="Tempel paragraf kutipan atau draf yang ingin diparafrase agar lolos uji kemiripan..."
                className="glass-input w-full px-3.5 py-2.5 text-base sm:text-xs leading-relaxed rounded-xl"
              />

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-[#AFC2B2] mb-1">
                    Mode Gaya Bahasa
                  </label>
                  <select
                    value={paraphraseMode}
                    onChange={(e) =>
                      setParaphraseMode(
                        e.target.value as
                          | 'akademik_formal'
                          | 'ringkas_padat'
                          | 'elaborasi_mendalam'
                          | 'sitasi_aman'
                      )
                    }
                    className="glass-input w-full px-2.5 py-2 text-base sm:text-xs rounded-xl"
                  >
                    <option value="akademik_formal" className="bg-[#122218]">Akademik Formal (EYD V)</option>
                    <option value="sitasi_aman" className="bg-[#122218]">Sitasi Aman (Jaga Kutipan)</option>
                    <option value="elaborasi_mendalam" className="bg-[#122218]">Elaborasi Mendalam</option>
                    <option value="ringkas_padat" className="bg-[#122218]">Ringkas & Padat</option>
                  </select>
                </div>

                <label className="flex items-end pb-2 gap-2 text-xs text-[#D6E3D2] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={preserveCitations}
                    onChange={(e) => setPreserveCitations(e.target.checked)}
                    className="rounded border-white/25 accent-[#CFE0BE]"
                  />
                  <span>Jaga sitasi & angka</span>
                </label>
              </div>

              <button
                type="button"
                onClick={handleRunParaphrase}
                disabled={paraphraseLoading}
                className="btn-sage w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full text-xs disabled:opacity-60 cursor-pointer min-h-[44px]"
              >
                {paraphraseLoading ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    Memproses Parafrase AI...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" />
                    Proses Parafrase Anti-Plagiasi
                  </>
                )}
              </button>

              {paraphraseError && (
                <div className="p-3 rounded-xl bg-red-950/50 border border-red-400/30 text-xs text-red-200">
                  {paraphraseError}
                </div>
              )}

              {paraphraseResult && (
                <div className="p-3.5 rounded-2xl glass-subpanel space-y-3 animate-glass-enter">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#CFE0BE]">Hasil Parafrase</span>
                    <span className="font-mono tabular-nums text-[#AFC2B2]">
                      Reduksi kesamaan: ~{paraphraseResult.estimatedOriginalityGain}%
                    </span>
                  </div>

                  <p className="text-xs leading-relaxed text-[#F2F6EE] whitespace-pre-line">
                    {paraphraseResult.paraphrasedText}
                  </p>

                  {paraphraseResult.transformations?.length > 0 && (
                    <ul className="text-[11px] text-[#AFC2B2] space-y-1 border-t border-white/10 pt-2">
                      {paraphraseResult.transformations.map((item) => (
                        <li key={item}>• {item}</li>
                      ))}
                    </ul>
                  )}

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handleInsertParaphrase}
                      className="btn-sage flex-1 px-3 py-2 text-xs rounded-full cursor-pointer min-h-[40px]"
                    >
                      Sisipkan ke Naskah
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopyText(paraphraseResult.paraphrasedText)}
                      className="btn-glass inline-flex items-center gap-1 px-3.5 py-2 text-xs font-medium rounded-full cursor-pointer min-h-[40px]"
                    >
                      <ClipboardCopy className="w-3.5 h-3.5" />
                      {copiedParaphrase ? 'Tersalin' : 'Salin'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {studioTab === 'assist' && (
            <div className="space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-sm font-semibold text-[#F2F6EE]">
                  <Wand2 className="w-4 h-4 text-[#CFE0BE]" />
                  <span>Asisten {activeLabel}</span>
                </div>
                <span className="text-[11px] font-medium text-[#AFC2B2]">
                  {referenceMode === 'catatan_kaki' ? 'Mode Catatan Kaki' : 'Mode Sitasi'}
                </span>
              </div>

              <textarea
                rows={3}
                value={assistPromptNote}
                onChange={(e) => setAssistPromptNote(e.target.value)}
                placeholder="Catatan khusus untuk AI (misal: fokus pada metode studi kasus atau lengkapi analisis teori)..."
                className="glass-input w-full px-3.5 py-2.5 text-base sm:text-xs rounded-xl"
              />

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={assistLoading}
                  onClick={() =>
                    void handleRunAssist('Susun kerangka dan draf awal sesuai pedoman template aktif')
                  }
                  className="btn-glass px-3 py-2.5 text-xs font-medium rounded-xl disabled:opacity-50 cursor-pointer text-left min-h-[44px]"
                >
                  Buat Kerangka & Draf
                </button>
                <button
                  type="button"
                  disabled={assistLoading}
                  onClick={() =>
                    void handleRunAssist('Evaluasi koherensi ilmiah dan perbaiki tata bahasa sesuai EYD V')
                  }
                  className="btn-glass px-3 py-2.5 text-xs font-medium rounded-xl disabled:opacity-50 cursor-pointer text-left min-h-[44px]"
                >
                  Review & Haluskan EYD
                </button>
              </div>

              {assistLoading && (
                <div className="text-xs text-[#AFC2B2] flex items-center gap-2 py-2">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#CFE0BE]" />
                  <span>Menyusun rekomendasi akademik...</span>
                </div>
              )}

              {assistError && (
                <div className="p-3 rounded-xl bg-red-950/50 border border-red-400/30 text-xs text-red-200">
                  {assistError}
                </div>
              )}

              {assistResult && (
                <div className="p-3.5 rounded-2xl glass-subpanel space-y-3 animate-glass-enter">
                  <div className="text-xs font-semibold text-[#F2F6EE]">Saran Naskah</div>
                  <p className="text-xs leading-relaxed text-[#D6E3D2] whitespace-pre-line max-h-56 overflow-y-auto">
                    {assistResult.suggestedContent}
                  </p>
                  {assistResult.suggestedFootnotes && referenceMode === 'catatan_kaki' && (
                    <div className="border-t border-white/10 pt-2 space-y-1">
                      <span className="text-[11px] font-semibold text-[#CFE0BE]">
                        Saran Catatan Kaki:
                      </span>
                      <p className="text-[11px] text-[#AFC2B2] whitespace-pre-line">
                        {assistResult.suggestedFootnotes}
                      </p>
                    </div>
                  )}
                  {assistResult.advisorNotes?.length > 0 && (
                    <div className="border-t border-white/10 pt-2 space-y-1">
                      <span className="text-[11px] font-semibold text-[#F2F6EE]">
                        Catatan Pembimbing:
                      </span>
                      <ul className="text-[11px] text-[#AFC2B2] space-y-1">
                        {assistResult.advisorNotes.map((n) => (
                          <li key={n}>• {n}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={handleAppendAssist}
                    className="btn-sage w-full px-3 py-2 text-xs rounded-full cursor-pointer min-h-[40px]"
                  >
                    Tambahkan ke Akhir Bagian
                  </button>
                </div>
              )}
            </div>
          )}

          {studioTab === 'guideline' && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#F2F6EE]">
                <BookOpen className="w-4 h-4 text-[#CFE0BE]" />
                <span>Pedoman {template.shortName}</span>
              </div>

              <div className="p-3.5 rounded-2xl glass-subpanel text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-[#AFC2B2]">Kertas & Margin</span>
                  <span className="font-mono tabular-nums text-[#F2F6EE]">
                    {activeThesis.paperSize || template.paperSize} ·{' '}
                    {activeThesis.marginTop ?? (docType === 'makalah' ? 4 : template.marginsCm.top)}-
                    {activeThesis.marginLeft ?? (docType === 'makalah' ? 3 : template.marginsCm.left)}-
                    {activeThesis.marginBottom ?? (docType === 'makalah' ? 3 : template.marginsCm.bottom)}-
                    {activeThesis.marginRight ?? (docType === 'makalah' ? 3 : template.marginsCm.right)} cm
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#AFC2B2]">Tipografi & Kolom</span>
                  <span className="text-[#F2F6EE]">
                    {template.fontFamily} {template.fontSizePt}pt · Spasi {template.lineSpacing}
                    {docType === 'jurnal' && template.columnCount === 2 ? ' · 2 Kolom' : ''}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#AFC2B2]">Standar Sitasi</span>
                  <span className="text-[#F2F6EE]">
                    {activeThesis.citationStyle} ·{' '}
                    {referenceMode === 'catatan_kaki' ? 'Catatan Kaki' : 'Sitasi Saja'}
                  </span>
                </div>
              </div>

              {template.sectionGuide && (
                <div className="p-3 rounded-2xl glass-subpanel text-xs text-[#AFC2B2] whitespace-pre-line">
                  <div className="font-semibold text-[#F2F6EE] mb-1">
                    Struktur Template Unggahan Kampus:
                  </div>
                  {template.sectionGuide}
                </div>
              )}

              <div className="space-y-2">
                <span className="text-xs font-semibold text-[#D6E3D2]">
                  Sub-bagian ({activeLabel}):
                </span>
                <ul className="space-y-1.5">
                  {template.chapterGuidelines[resolvedChapterKey].sections.map((sec) => (
                    <li key={sec} className="flex items-start gap-2 text-xs text-[#AFC2B2]">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#CFE0BE] shrink-0 mt-0.5" />
                      <span>{sec}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
