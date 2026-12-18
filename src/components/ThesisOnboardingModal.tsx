import { useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { Check, FileText, ImagePlus, RefreshCw, Ruler, Sparkles, Trash2, Upload, X } from 'lucide-react';
import {
  CAMPUS_TEMPLATES,
  customDocToCampusTemplate,
  getTemplateById,
  MAKALAH_DEFAULT_MARGINS,
} from '../data/campusTemplates';
import type {
  ChapterKey,
  CitationStyle,
  CoverLogoPosition,
  CustomTemplateDoc,
  DocType,
  JournalSearchResult,
  ReferenceMode,
  Thesis,
  ThesisReference,
} from '../types/thesis';
import { saveTemplateDocx } from '../utils/templateDocxStore';

async function compressLogoFileToDataUrl(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Gagal memuat gambar logo kampus.'));
      el.src = objectUrl;
    });
    const maxDim = 280;
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const width = Math.max(32, Math.round((img.naturalWidth || 200) * scale));
    const height = Math.max(32, Math.round((img.naturalHeight || 200) * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Kanvas browser tidak tersedia.');
    ctx.drawImage(img, 0, 0, width, height);
    let dataUrl = canvas.toDataURL('image/png');
    if (dataUrl.length > 175000) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.86);
    }
    if (dataUrl.length > 210000) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.72);
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

interface ThesisOnboardingModalProps {
  mode: 'create' | 'edit';
  initialThesis?: Thesis | null;
  defaultDocType?: DocType;
  customTemplates?: CustomTemplateDoc[];
  defaultAuthorName?: string;
  onSaveCustomTemplate?: (input: {
    name: string;
    shortName: string;
    city?: string;
    citationStyle: CitationStyle;
    referenceMode: ReferenceMode;
    fontFamily: string;
    fontSizePt: number;
    lineSpacing: number;
    marginTop: number;
    marginLeft: number;
    marginBottom: number;
    marginRight: number;
    paperSize: 'A4' | 'Letter';
    columnCount?: 1 | 2;
    highlightsText?: string;
    sectionGuide?: string;
    sourceFileName?: string;
  }) => Promise<string | undefined>;
  onClose: () => void;
  onSubmit: (data: {
    docType: DocType;
    referenceMode: ReferenceMode;
    title: string;
    subtitle: string;
    authorName: string;
    nim: string;
    university: string;
    faculty: string;
    department: string;
    advisor1: string;
    advisor2: string;
    year: string;
    templateId: string;
    citationStyle: CitationStyle;
    abstractKeywords?: string;
    coverLogoDataUrl?: string;
    coverLogoSizePx?: number;
    coverLogoPosition?: CoverLogoPosition;
    paperSize?: 'A4' | 'Letter';
    marginTop?: number;
    marginLeft?: number;
    marginBottom?: number;
    marginRight?: number;
    prefilledSections?: Partial<Record<ChapterKey, string>>;
    prefilledFootnotes?: Partial<Record<ChapterKey, string>>;
    initialReferences?: Array<
      Omit<ThesisReference, 'id' | 'thesisId' | 'ownerId' | 'createdAt' | 'updatedAt'>
    >;
  }) => Promise<void>;
}

export function ThesisOnboardingModal({
  mode,
  initialThesis,
  defaultDocType = 'skripsi',
  customTemplates = [],
  defaultAuthorName = '',
  onSaveCustomTemplate,
  onClose,
  onSubmit,
}: ThesisOnboardingModalProps) {
  const initialDocType: DocType = initialThesis?.docType || defaultDocType;
  const initialTemplateId =
    initialThesis?.templateId || (initialDocType === 'makalah' ? 'makalah_standar' : 'sn_dikti');
  const initialTplObj = getTemplateById(initialTemplateId, customTemplates);

  const [docType, setDocType] = useState<DocType>(initialDocType);
  const [referenceMode, setReferenceMode] = useState<ReferenceMode>(
    initialThesis?.referenceMode || 'sitasi'
  );
  const [title, setTitle] = useState(initialThesis?.title || '');
  const [subtitle, setSubtitle] = useState(initialThesis?.subtitle || '');
  const [authorName, setAuthorName] = useState(initialThesis?.authorName || defaultAuthorName);
  const [nim, setNim] = useState(initialThesis?.nim || '');
  const [templateId, setTemplateId] = useState(initialTemplateId);
  const [citationStyle, setCitationStyle] = useState<CitationStyle>(
    initialThesis?.citationStyle || initialTplObj.citationStyle || 'APA7'
  );
  const [university, setUniversity] = useState(initialThesis?.university || '');
  const [faculty, setFaculty] = useState(initialThesis?.faculty || '');
  const [department, setDepartment] = useState(initialThesis?.department || '');
  const [advisor1, setAdvisor1] = useState(initialThesis?.advisor1 || '');
  const [advisor2, setAdvisor2] = useState(initialThesis?.advisor2 || '');
  const [year, setYear] = useState(initialThesis?.year || String(new Date().getFullYear()));
  const [coverLogoDataUrl, setCoverLogoDataUrl] = useState(initialThesis?.coverLogoDataUrl || '');
  const [coverLogoSizePx, setCoverLogoSizePx] = useState<number>(
    initialThesis?.coverLogoSizePx || 96
  );
  const [coverLogoPosition, setCoverLogoPosition] = useState<CoverLogoPosition>(
    initialThesis?.coverLogoPosition || 'above_title'
  );
  const [paperSize, setPaperSize] = useState<'A4' | 'Letter'>(
    initialThesis?.paperSize || (initialDocType === 'makalah' ? 'A4' : initialTplObj.paperSize)
  );
  const [marginTop, setMarginTop] = useState<number>(
    initialThesis?.marginTop ??
      (initialDocType === 'makalah' ? MAKALAH_DEFAULT_MARGINS.top : initialTplObj.marginsCm.top)
  );
  const [marginLeft, setMarginLeft] = useState<number>(
    initialThesis?.marginLeft ??
      (initialDocType === 'makalah' ? MAKALAH_DEFAULT_MARGINS.left : initialTplObj.marginsCm.left)
  );
  const [marginBottom, setMarginBottom] = useState<number>(
    initialThesis?.marginBottom ??
      (initialDocType === 'makalah'
        ? MAKALAH_DEFAULT_MARGINS.bottom
        : initialTplObj.marginsCm.bottom)
  );
  const [marginRight, setMarginRight] = useState<number>(
    initialThesis?.marginRight ??
      (initialDocType === 'makalah' ? MAKALAH_DEFAULT_MARGINS.right : initialTplObj.marginsCm.right)
  );

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploadingTemplate, setUploadingTemplate] = useState(false);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [autoGenerateSinta, setAutoGenerateSinta] = useState(
    mode === 'create' && (initialDocType === 'makalah' || initialDocType === 'jurnal')
  );
  const [sintaYearFrom, setSintaYearFrom] = useState('2020');
  const [submitStatusText, setSubmitStatusText] = useState<string | null>(null);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [coverNotice, setCoverNotice] = useState<string | null>(null);
  const [coverError, setCoverError] = useState<string | null>(null);
  const [autoGenerateAfterCover, setAutoGenerateAfterCover] = useState(true);
  const [logoError, setLogoError] = useState<string | null>(null);

  const allTemplates = useMemo(
    () => [...customTemplates.map(customDocToCampusTemplate), ...CAMPUS_TEMPLATES],
    [customTemplates]
  );

  const handleTemplateChange = (id: string) => {
    setTemplateId(id);
    const tpl = getTemplateById(id, customTemplates);
    setCitationStyle(tpl.citationStyle);
    if (tpl.referenceMode) {
      setReferenceMode(tpl.referenceMode);
    }
    setPaperSize(tpl.paperSize);
    setMarginTop(tpl.marginsCm.top);
    setMarginLeft(tpl.marginsCm.left);
    setMarginBottom(tpl.marginsCm.bottom);
    setMarginRight(tpl.marginsCm.right);
    if (!university) {
      setUniversity(tpl.name);
    }
  };

  const handleDocTypeSwitch = (nextType: DocType) => {
    setDocType(nextType);
    if (nextType === 'makalah') {
      if (mode === 'create') {
        setAutoGenerateSinta(true);
        if (templateId === 'sn_dikti') {
          setTemplateId('makalah_standar');
        }
      }
      setPaperSize('A4');
      setMarginTop(MAKALAH_DEFAULT_MARGINS.top);
      setMarginLeft(MAKALAH_DEFAULT_MARGINS.left);
      setMarginBottom(MAKALAH_DEFAULT_MARGINS.bottom);
      setMarginRight(MAKALAH_DEFAULT_MARGINS.right);
    } else {
      if (mode === 'create' && nextType === 'jurnal') {
        setAutoGenerateSinta(true);
      }
      const fallbackTplId = templateId === 'makalah_standar' ? 'sn_dikti' : templateId;
      if (templateId === 'makalah_standar') {
        setTemplateId(fallbackTplId);
      }
      const tpl = getTemplateById(fallbackTplId, customTemplates);
      setPaperSize(tpl.paperSize);
      setMarginTop(tpl.marginsCm.top);
      setMarginLeft(tpl.marginsCm.left);
      setMarginBottom(tpl.marginsCm.bottom);
      setMarginRight(tpl.marginsCm.right);
    }
  };

  const handleCoverLogoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setLogoError('Pilih file gambar logo (.png, .jpg, atau .webp).');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setLogoError('Ukuran gambar logo maksimal 5 MB.');
      return;
    }
    setLogoError(null);
    try {
      const compressed = await compressLogoFileToDataUrl(file);
      setCoverLogoDataUrl(compressed);
    } catch (err) {
      setLogoError(err instanceof Error ? err.message : 'Gagal memproses gambar logo kampus.');
    }
  };

  const handleTemplateFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) {
      setUploadError('Ukuran file template maksimal 8 MB.');
      return;
    }

    setUploadingTemplate(true);
    setUploadError(null);
    setUploadNotice(null);
    try {
      const base64Data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = String(reader.result || '');
          resolve(result.includes(',') ? result.split(',')[1] : result);
        };
        reader.onerror = () => reject(new Error('Gagal membaca file template.'));
        reader.readAsDataURL(file);
      });

      const res = await fetch('/api/templates/parse-upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: file.name,
          mimeType: file.type,
          base64Data,
        }),
      });
      const rawText = await res.text();
      let data: Record<string, unknown> = {};
      try {
        data = rawText ? (JSON.parse(rawText) as Record<string, unknown>) : {};
      } catch {
        throw new Error(
          res.status === 504 || rawText.includes('upstream')
            ? 'Server sedang memproses terlalu lama. Silakan klik ulang unggah template.'
            : 'Gagal membaca pedoman dari file template.'
        );
      }
      if (!res.ok) {
        throw new Error(String(data.error || 'Gagal membaca pedoman dari file template.'));
      }

      const tplName = String(data.name || file.name.replace(/\.[^.]+$/, ''));
      const nextStyle: CitationStyle = (data.citationStyle as CitationStyle) || 'APA7';
      const nextRefMode: ReferenceMode =
        data.referenceMode === 'catatan_kaki' ? 'catatan_kaki' : 'sitasi';
      const nextPaperSize: 'A4' | 'Letter' = data.paperSize === 'Letter' ? 'Letter' : 'A4';
      const nextTop = Number(data.marginTop) || 3;
      const nextLeft = Number(data.marginLeft) || 4;
      const nextBottom = Number(data.marginBottom) || 3;
      const nextRight = Number(data.marginRight) || 3;
      const nextCols: 1 | 2 = Number(data.columnCount) === 2 ? 2 : 1;

      if (onSaveCustomTemplate) {
        const savedId = await onSaveCustomTemplate({
          name: tplName,
          shortName: String(data.shortName || 'KAMPUS').slice(0, 20),
          city: String(data.city || 'Kampus Sendiri'),
          citationStyle: nextStyle,
          referenceMode: nextRefMode,
          fontFamily: String(data.fontFamily || 'Times New Roman'),
          fontSizePt: Number(data.fontSizePt) || 12,
          lineSpacing: Number(data.lineSpacing) || 1.5,
          marginTop: nextTop,
          marginLeft: nextLeft,
          marginBottom: nextBottom,
          marginRight: nextRight,
          paperSize: nextPaperSize,
          columnCount: nextCols,
          highlightsText: Array.isArray(data.highlights) ? (data.highlights as string[]).join('\n') : '',
          sectionGuide: String(data.sectionGuide || ''),
          sourceFileName: file.name,
        });
        if (savedId) {
          if (file.name.toLowerCase().endsWith('.docx')) {
            await saveTemplateDocx(savedId, base64Data);
          }
          setTemplateId(savedId);
        }
      }

      setCitationStyle(nextStyle);
      setReferenceMode(nextRefMode);
      setPaperSize(nextPaperSize);
      setMarginTop(nextTop);
      setMarginLeft(nextLeft);
      setMarginBottom(nextBottom);
      setMarginRight(nextRight);
      if (!university) {
        setUniversity(tplName);
      }
      setUploadNotice(
        `Template "${tplName}" (${nextCols} kolom, ${String(data.fontFamily || 'Times New Roman')} ${
          Number(data.fontSizePt) || 12
        }pt) berhasil diunggah & dipilih.`
      );
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Gagal mengunggah template.');
    } finally {
      setUploadingTemplate(false);
    }
  };

  interface SubmitOverrides {
    title?: string;
    subtitle?: string;
    authorName?: string;
    nim?: string;
    university?: string;
    faculty?: string;
    department?: string;
    advisor1?: string;
    year?: string;
    autoSintaOverride?: boolean;
  }

  const runSubmitProject = async (overrides?: SubmitOverrides) => {
    const effectiveTitle = (overrides?.title ?? title).trim();
    const effectiveSubtitle = (overrides?.subtitle ?? subtitle).trim();
    const effectiveAuthorName =
      (overrides?.authorName ?? authorName).trim() ||
      (docType === 'makalah' || docType === 'jurnal' ? 'Mahasiswa Peneliti' : '');
    const effectiveNim = (overrides?.nim ?? nim).trim();
    const effectiveUniversity = (overrides?.university ?? university).trim();
    const effectiveFaculty = (overrides?.faculty ?? faculty).trim();
    const effectiveDepartment = (overrides?.department ?? department).trim();
    const effectiveAdvisor1 = (overrides?.advisor1 ?? advisor1).trim();
    const effectiveYear = (overrides?.year ?? year).trim() || String(new Date().getFullYear());
    const shouldGenerateSinta = overrides?.autoSintaOverride ?? autoGenerateSinta;

    if (!effectiveTitle || !effectiveAuthorName) {
      setError('Judul naskah dan nama penulis wajib diisi.');
      return;
    }

    setSubmitting(true);
    setError(null);
    setSubmitStatusText(null);
    try {
      let abstractKeywords: string | undefined;
      let prefilledSections: Partial<Record<ChapterKey, string>> | undefined;
      let prefilledFootnotes: Partial<Record<ChapterKey, string>> | undefined;
      let initialReferences:
        | Array<Omit<ThesisReference, 'id' | 'thesisId' | 'ownerId' | 'createdAt' | 'updatedAt'>>
        | undefined;

      if (
        mode === 'create' &&
        (docType === 'makalah' || docType === 'jurnal') &&
        shouldGenerateSinta
      ) {
        const selectedTpl = getTemplateById(templateId, customTemplates);
        const matchedCustom = customTemplates.find((c) => c.id === templateId);

        const postStep = async <T,>(stepBody: Record<string, unknown>): Promise<T> => {
          for (let attempt = 0; attempt < 2; attempt++) {
            const res = await fetch('/api/ai/generate-sinta-paper', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(stepBody),
            });
            const rawText = await res.text();
            let parsed: T & { error?: string };
            try {
              parsed = (rawText ? JSON.parse(rawText) : {}) as T & { error?: string };
            } catch {
              const isGatewayTimeout = res.status === 504 || rawText.includes('upstream');
              if (isGatewayTimeout && attempt === 0) {
                continue;
              }
              throw new Error(
                isGatewayTimeout
                  ? 'Koneksi ke server AI sempat habis waktu. Silakan ketuk tombol buat naskah sekali lagi.'
                  : 'Respons server penyusunan naskah tidak valid. Silakan coba lagi.'
              );
            }
            if (!res.ok) {
              if ((res.status === 504 || res.status === 503) && attempt === 0) {
                continue;
              }
              throw new Error(parsed.error || 'Gagal menyusun naskah otomatis berbasis SINTA.');
            }
            return parsed;
          }
          throw new Error('Gagal menyusun naskah otomatis berbasis SINTA.');
        };

        const basePayload = {
          topic: effectiveTitle,
          docType,
          templateName: selectedTpl.name,
          sectionGuide: matchedCustom?.sectionGuide || '',
          citationStyle,
          referenceMode,
          authorName: effectiveAuthorName,
          university: effectiveUniversity,
          advisor1: effectiveAdvisor1,
          subtitle: effectiveSubtitle,
          yearFrom: sintaYearFrom,
        };

        setSubmitStatusText('1/2 Memverifikasi artikel SINTA & DOI aktif...');
        const refsData = await postStep<{ references?: JournalSearchResult[] }>({
          ...basePayload,
          step: 'refs',
        });
        const rawRefs: JournalSearchResult[] = Array.isArray(refsData.references)
          ? refsData.references
          : [];

        setSubmitStatusText(
          docType === 'makalah'
            ? `2/2 Menyusun Kata Pengantar, Daftar Isi & Bab I–III (${rawRefs.length} DOI aktif)...`
            : `2/2 Menyusun Abstrak hingga Kesimpulan Jurnal (${rawRefs.length} DOI aktif)...`
        );

        const [introData, theoryData, closingData] = await Promise.all([
          postStep<{
            abstractKeywords?: string;
            sections?: Partial<Record<ChapterKey, string>>;
            footnotesBySection?: Partial<Record<ChapterKey, string>>;
          }>({ ...basePayload, step: 'intro', references: rawRefs }),
          postStep<{
            sections?: Partial<Record<ChapterKey, string>>;
            footnotesBySection?: Partial<Record<ChapterKey, string>>;
          }>({ ...basePayload, step: 'theory', references: rawRefs }),
          postStep<{
            sections?: Partial<Record<ChapterKey, string>>;
            footnotesBySection?: Partial<Record<ChapterKey, string>>;
          }>({ ...basePayload, step: 'closing', references: rawRefs }),
        ]);

        if (docType === 'makalah') {
          abstractKeywords = undefined;
          prefilledSections = {
            kata_pengantar: introData.sections?.kata_pengantar || '',
            daftar_isi: introData.sections?.daftar_isi || '',
            bab1: introData.sections?.bab1 || '',
            bab2: theoryData.sections?.bab2 || '',
            bab5: closingData.sections?.bab5 || '',
          };
          prefilledFootnotes = {
            kata_pengantar: '',
            daftar_isi: '',
            bab1: introData.footnotesBySection?.bab1 || '',
            bab2: theoryData.footnotesBySection?.bab2 || '',
            bab5: closingData.footnotesBySection?.bab5 || '',
          };
        } else {
          abstractKeywords = introData.abstractKeywords || '';
          prefilledSections = {
            abstrak: introData.sections?.abstrak || '',
            bab1: introData.sections?.bab1 || '',
            bab2: theoryData.sections?.bab2 || '',
            bab3: closingData.sections?.bab3 || '',
            bab5: closingData.sections?.bab5 || '',
          };
          prefilledFootnotes = {
            abstrak: introData.footnotesBySection?.abstrak || '',
            bab1: introData.footnotesBySection?.bab1 || '',
            bab2: theoryData.footnotesBySection?.bab2 || '',
            bab3: closingData.footnotesBySection?.bab3 || '',
            bab5: closingData.footnotesBySection?.bab5 || '',
          };
        }

        initialReferences = rawRefs.map((r) => ({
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
          sourceType: 'journal',
          auditStatus: 'valid',
          auditNotes: r.doi
            ? `Terverifikasi DOI aktif (https://doi.org/${r.doi}) dari basis data ilmiah.`
            : 'Referensi terverifikasi otomatis dari basis data SINTA / OpenAlex.',
        }));
        setSubmitStatusText(
          docType === 'makalah'
            ? 'Menyimpan tata letak makalah & daftar pustaka...'
            : 'Menyimpan artikel jurnal & daftar pustaka...'
        );
      }

      await onSubmit({
        docType,
        referenceMode,
        title: effectiveTitle,
        subtitle: effectiveSubtitle,
        authorName: effectiveAuthorName,
        nim: effectiveNim,
        university: effectiveUniversity,
        faculty: effectiveFaculty,
        department: effectiveDepartment,
        advisor1: effectiveAdvisor1,
        advisor2,
        year: effectiveYear,
        templateId,
        citationStyle,
        abstractKeywords,
        coverLogoDataUrl: coverLogoDataUrl || undefined,
        coverLogoSizePx: Math.round(coverLogoSizePx),
        coverLogoPosition,
        paperSize,
        marginTop,
        marginLeft,
        marginBottom,
        marginRight,
        prefilledSections,
        prefilledFootnotes,
        initialReferences,
      });
      onClose();
    } catch (err) {
      let friendly = err instanceof Error ? err.message : 'Gagal menyimpan proyek naskah.';
      try {
        const parsed = JSON.parse(friendly) as { error?: string };
        if (parsed?.error) friendly = parsed.error;
      } catch {
        // Keep original string
      }
      setError(friendly);
    } finally {
      setSubmitting(false);
      setSubmitStatusText(null);
    }
  };

  const handleCoverFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) {
      setCoverError('Ukuran berkas cover maksimal 8 MB.');
      return;
    }

    setUploadingCover(true);
    setCoverError(null);
    setCoverNotice(null);
    setError(null);

    try {
      const base64Data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = String(reader.result || '');
          resolve(result.includes(',') ? result.split(',')[1] : result);
        };
        reader.onerror = () => reject(new Error('Gagal membaca berkas cover makalah.'));
        reader.readAsDataURL(file);
      });

      const res = await fetch('/api/ai/parse-cover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: file.name,
          mimeType: file.type,
          base64Data,
        }),
      });

      const rawText = await res.text();
      let data: Record<string, unknown> = {};
      try {
        data = rawText ? (JSON.parse(rawText) as Record<string, unknown>) : {};
      } catch {
        throw new Error(
          res.status === 504 || rawText.includes('upstream')
            ? 'Server sedang memproses cover terlalu lama. Silakan unggah ulang cover Anda.'
            : 'Gagal membaca isi cover makalah.'
        );
      }
      if (!res.ok) {
        throw new Error(String(data.error || 'Gagal mengekstrak informasi dari cover makalah.'));
      }

      const extractedTitle = String(data.title || '').trim();
      if (!extractedTitle) {
        throw new Error(
          'Judul makalah pada cover belum terbaca. Pastikan foto/dokumen cover jelas atau ketik judul secara manual.'
        );
      }

      const extractedSubtitle = String(data.subtitle || '').trim();
      const extractedAuthor = String(data.authorName || '').trim();
      const extractedNim = String(data.nim || '').trim();
      const extractedUniversity = String(data.university || '').trim();
      const extractedFaculty = String(data.faculty || '').trim();
      const extractedDepartment = String(data.department || '').trim();
      const extractedAdvisor1 = String(data.advisor1 || '').trim();
      const extractedYear = String(data.year || '').trim();

      setTitle(extractedTitle);
      if (extractedSubtitle) setSubtitle(extractedSubtitle);
      if (extractedAuthor) {
        setAuthorName(extractedAuthor);
      } else if (!authorName.trim()) {
        setAuthorName('Mahasiswa Peneliti');
      }
      if (extractedNim) setNim(extractedNim);
      if (extractedUniversity) setUniversity(extractedUniversity);
      if (extractedFaculty) setFaculty(extractedFaculty);
      if (extractedDepartment) setDepartment(extractedDepartment);
      if (extractedAdvisor1) setAdvisor1(extractedAdvisor1);
      if (extractedYear) setYear(extractedYear);

      setCoverNotice(`Cover terbaca: "${extractedTitle}"`);
      setUploadingCover(false);

      if (autoGenerateAfterCover) {
        setAutoGenerateSinta(true);
        await runSubmitProject({
          title: extractedTitle,
          subtitle: extractedSubtitle || subtitle,
          authorName: extractedAuthor || authorName || 'Mahasiswa Peneliti',
          nim: extractedNim || nim,
          university: extractedUniversity || university,
          faculty: extractedFaculty || faculty,
          department: extractedDepartment || department,
          advisor1: extractedAdvisor1 || advisor1,
          year: extractedYear || year,
          autoSintaOverride: true,
        });
      }
    } catch (err) {
      setCoverError(err instanceof Error ? err.message : 'Gagal membaca cover makalah.');
      setUploadingCover(false);
    }
  };

  const handleFormSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await runSubmitProject();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto">
      <div className="glass-panel rounded-t-3xl sm:rounded-3xl max-w-2xl w-full p-5 sm:p-6 space-y-5 max-h-[92dvh] overflow-y-auto animate-glass-enter">
        <div className="w-10 h-1 rounded-full bg-white/25 mx-auto sm:hidden" aria-hidden="true" />

        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div>
            <h2 className="font-serif text-xl sm:text-2xl font-semibold text-[#F2F6EE]">
              {mode === 'create' ? 'Buat Naskah Baru' : 'Identitas & Pengaturan Naskah'}
            </h2>
            <p className="text-xs text-[#AFC2B2] mt-0.5">
              Pilih jenis dokumen serta mode rujukan catatan kaki atau sitasi dalam teks.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2.5 rounded-full glass-subpanel text-[#AFC2B2] hover:text-[#F2F6EE] cursor-pointer min-h-[44px] min-w-[44px] flex items-center justify-center"
            aria-label="Tutup modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleFormSubmit} className="space-y-4">
          {error && (
            <div className="p-3 rounded-xl border border-red-400/30 bg-red-950/50 text-xs sm:text-sm text-red-200">
              {error}
            </div>
          )}

          {/* Document Type & Reference Mode */}
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#D6E3D2] mb-1.5">
                Jenis Dokumen Akademik
              </label>
              <div className="grid grid-cols-3 gap-1 p-1 glass-subpanel rounded-xl text-xs">
                <button
                  type="button"
                  onClick={() => handleDocTypeSwitch('skripsi')}
                  className={`py-2 px-2 rounded-lg font-semibold transition-colors cursor-pointer min-h-[40px] ${
                    docType === 'skripsi'
                      ? 'bg-[#CFE0BE] text-[#0E1E14]'
                      : 'text-[#AFC2B2] hover:text-[#F2F6EE]'
                  }`}
                >
                  Skripsi
                </button>
                <button
                  type="button"
                  onClick={() => handleDocTypeSwitch('makalah')}
                  className={`py-2 px-2 rounded-lg font-semibold transition-colors cursor-pointer min-h-[40px] ${
                    docType === 'makalah'
                      ? 'bg-[#CFE0BE] text-[#0E1E14]'
                      : 'text-[#AFC2B2] hover:text-[#F2F6EE]'
                  }`}
                >
                  Makalah
                </button>
                <button
                  type="button"
                  onClick={() => handleDocTypeSwitch('jurnal')}
                  className={`py-2 px-2 rounded-lg font-semibold transition-colors cursor-pointer min-h-[40px] ${
                    docType === 'jurnal'
                      ? 'bg-[#CFE0BE] text-[#0E1E14]'
                      : 'text-[#AFC2B2] hover:text-[#F2F6EE]'
                  }`}
                >
                  Jurnal
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#D6E3D2] mb-1.5">
                Mode Rujukan Penulisan
              </label>
              <div className="grid grid-cols-2 gap-1 p-1 glass-subpanel rounded-xl text-xs">
                <button
                  type="button"
                  onClick={() => setReferenceMode('sitasi')}
                  className={`py-2 px-3 rounded-lg font-semibold transition-colors cursor-pointer min-h-[40px] ${
                    referenceMode === 'sitasi'
                      ? 'bg-[#CFE0BE] text-[#0E1E14]'
                      : 'text-[#AFC2B2] hover:text-[#F2F6EE]'
                  }`}
                >
                  Sitasi Saja
                </button>
                <button
                  type="button"
                  onClick={() => setReferenceMode('catatan_kaki')}
                  className={`py-2 px-3 rounded-lg font-semibold transition-colors cursor-pointer min-h-[40px] ${
                    referenceMode === 'catatan_kaki'
                      ? 'bg-[#CFE0BE] text-[#0E1E14]'
                      : 'text-[#AFC2B2] hover:text-[#F2F6EE]'
                  }`}
                >
                  Catatan Kaki
                </button>
              </div>
            </div>
          </div>

          {/* Automatic SINTA Reference + Cover-Only Upload Card (separated for Makalah vs Jurnal) */}
          {mode === 'create' && (docType === 'makalah' || docType === 'jurnal') && (
            <div className="space-y-3">
              <div className="glass-subpanel rounded-2xl p-4 border border-[#A8E879]/40 bg-[#A8E879]/[0.04] space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs sm:text-sm font-semibold text-[#F2F6EE] flex items-center gap-1.5">
                      <FileText className="w-4 h-4 text-[#A8E879]" />
                      <span>
                        {docType === 'makalah'
                          ? 'Kirim Cover Makalah Saja (Tata Letak Otomatis di Bawah Cover)'
                          : 'Unggah Cover / Draf Awal Jurnal (Opsional)'}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#AFC2B2] mt-0.5 leading-relaxed">
                      {docType === 'makalah'
                        ? 'Cukup unggah file cover makalah (Word .docx, .pdf, atau foto/screenshot cover). Di bawah cover langsung tersusun otomatis Kata Pengantar, Daftar Isi, Bab I–III, dan Daftar Pustaka (tanpa Abstrak) dengan bahasa manusia alami.'
                        : 'Unggah cover atau draf awal (.docx, .pdf, atau foto) agar judul & identitas penulis terisi otomatis, lalu artikel jurnal disusun lengkap dengan Abstrak & DOI aktif.'}
                    </p>
                  </div>
                </div>

                <label
                  className={`btn-sage w-full px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer min-h-[44px] ${
                    uploadingCover || submitting ? 'opacity-60 pointer-events-none' : ''
                  }`}
                >
                  {uploadingCover ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Membaca judul &amp; identitas cover...</span>
                    </>
                  ) : (
                    <>
                      <Upload className="w-4 h-4" />
                      <span>
                        {docType === 'makalah'
                          ? 'Unggah Cover Makalah (.docx / .pdf / Foto)'
                          : 'Unggah Cover / Draf Jurnal (.docx / .pdf / Foto)'}
                      </span>
                    </>
                  )}
                  <input
                    type="file"
                    accept=".docx,.pdf,.png,.jpg,.jpeg,.webp,.txt"
                    disabled={uploadingCover || submitting}
                    onChange={handleCoverFileUpload}
                    className="sr-only"
                  />
                </label>

                <label className="flex items-center gap-2 text-[11px] text-[#D6E3D2] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoGenerateAfterCover}
                    onChange={(e) => setAutoGenerateAfterCover(e.target.checked)}
                    className="accent-[#CFE0BE] w-3.5 h-3.5 shrink-0"
                  />
                  <span>
                    {docType === 'makalah'
                      ? 'Langsung susun Kata Pengantar, Daftar Isi, Bab I–III & DOI di bawah cover'
                      : 'Langsung susun Abstrak, isi jurnal & referensi DOI aktif setelah terbaca'}
                  </span>
                </label>

                {coverNotice && (
                  <div className="text-[11px] text-[#CFE0BE] flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 shrink-0" />
                    <span>{coverNotice}</span>
                  </div>
                )}
                {coverError && (
                  <div className="text-[11px] text-red-300 bg-red-950/40 border border-red-400/25 rounded-lg px-2.5 py-1.5">
                    {coverError}
                  </div>
                )}
              </div>

              <div className="glass-subpanel rounded-2xl p-4 border border-[#A8E879]/25 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <label className="flex items-start gap-2.5 cursor-pointer flex-1">
                    <input
                      type="checkbox"
                      checked={autoGenerateSinta}
                      onChange={(e) => setAutoGenerateSinta(e.target.checked)}
                      className="mt-1 accent-[#CFE0BE] w-4 h-4 shrink-0"
                    />
                    <div>
                      <div className="text-xs sm:text-sm font-semibold text-[#F2F6EE] flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-[#A8E879]" />
                        <span>
                          {docType === 'makalah'
                            ? 'Susun Makalah Otomatis (Tanpa Abstrak + Referensi DOI Aktif)'
                            : 'Buat Artikel Jurnal Otomatis (Abstrak + SINTA DOI Aktif)'}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#AFC2B2] mt-0.5 leading-relaxed">
                        {docType === 'makalah'
                          ? 'Mengambil referensi SINTA ber-DOI aktif, menyusun Kata Pengantar, Daftar Isi, Bab I–III dengan pembahasan mendalam (termasuk Penelitian Terdahulu & Rekomendasi Penelitian yang Relevan), tanpa Abstrak dengan bahasa manusia alami.'
                          : 'Mengambil artikel SINTA ber-DOI aktif, menyusun Abstrak hingga Kesimpulan. Jika Anda mengunggah template jurnal (.docx), isi otomatis dimasukkan ke template sesuai font, ukuran, kolom & spasi asli.'}
                      </p>
                    </div>
                  </label>

                  {autoGenerateSinta && (
                    <div className="shrink-0">
                      <label className="block text-[10px] text-[#AFC2B2] mb-1">Sejak Tahun</label>
                      <select
                        value={sintaYearFrom}
                        onChange={(e) => setSintaYearFrom(e.target.value)}
                        className="glass-input px-2.5 py-1.5 rounded-lg text-xs font-mono tabular-nums"
                      >
                        <option value="2019" className="bg-[#122218]">2019+</option>
                        <option value="2020" className="bg-[#122218]">2020+</option>
                        <option value="2022" className="bg-[#122218]">2022+</option>
                        <option value="2024" className="bg-[#122218]">2024+</option>
                      </select>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-[#D6E3D2] mb-1.5">
              Judul {docType === 'makalah' ? 'Makalah' : docType === 'jurnal' ? 'Artikel Jurnal' : 'Skripsi'} *
            </label>
            <textarea
              rows={2}
              required
              maxLength={350}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                docType === 'makalah'
                  ? 'Contoh: Transformasi Tata Kelola Akademik Digital di Indonesia'
                  : docType === 'jurnal'
                  ? 'Contoh: Implementasi Literasi Digital Mahasiswa Berbasis SINTA pada Perguruan Tinggi'
                  : 'Contoh: Analisis Efektivitas Sistem Informasi Akademik Berbasis AI pada Perguruan Tinggi'
              }
              className="glass-input w-full px-3.5 py-2.5 text-base sm:text-sm rounded-xl"
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#D6E3D2] mb-1.5">
                Nama Penulis {docType === 'makalah' || docType === 'jurnal' ? '(opsional / terisi dari cover)' : '*'}
              </label>
              <input
                type="text"
                required={docType === 'skripsi'}
                maxLength={120}
                value={authorName}
                onChange={(e) => setAuthorName(e.target.value)}
                placeholder="Nama Mahasiswa"
                className="glass-input w-full px-3.5 py-2.5 text-base sm:text-sm rounded-xl"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#D6E3D2] mb-1.5">NIM / NPM</label>
              <input
                type="text"
                maxLength={40}
                value={nim}
                onChange={(e) => setNim(e.target.value)}
                placeholder="2106123456"
                className="glass-input w-full px-3.5 py-2.5 text-base sm:text-sm rounded-xl"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-[#D6E3D2]">
                Pedoman Template Kampus / Jurnal
              </label>
              <select
                value={templateId}
                onChange={(e) => handleTemplateChange(e.target.value)}
                className="glass-input w-full px-3.5 py-2.5 text-base sm:text-sm rounded-xl"
              >
                {allTemplates.map((tpl) => (
                  <option key={tpl.id} value={tpl.id} className="bg-[#122218] text-[#F2F6EE]">
                    {tpl.isCustom ? `[Unggahan] ${tpl.name}` : tpl.name}
                  </option>
                ))}
              </select>

              {onSaveCustomTemplate && (
                <div className="space-y-1.5">
                  <label className="btn-glass w-full px-3 py-2 rounded-xl text-xs font-medium inline-flex items-center justify-center gap-2 cursor-pointer min-h-[38px]">
                    {uploadingTemplate ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#CFE0BE]" />
                        <span>Mengekstrak format template...</span>
                      </>
                    ) : (
                      <>
                        <Upload className="w-3.5 h-3.5 text-[#CFE0BE]" />
                        <span>Upload Template Kampus/Jurnal (.docx/.pdf)</span>
                      </>
                    )}
                    <input
                      type="file"
                      accept=".docx,.pdf,.txt,.md"
                      disabled={uploadingTemplate}
                      onChange={handleTemplateFileUpload}
                      className="sr-only"
                    />
                  </label>

                  {uploadNotice && (
                    <div className="text-[11px] text-[#CFE0BE] flex items-center gap-1.5">
                      <Check className="w-3.5 h-3.5 shrink-0" />
                      <span>{uploadNotice}</span>
                    </div>
                  )}
                  {uploadError && (
                    <div className="text-[11px] text-red-300">{uploadError}</div>
                  )}
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#D6E3D2] mb-1.5">
                Gaya Format Daftar Pustaka
              </label>
              <select
                value={citationStyle}
                onChange={(e) => setCitationStyle(e.target.value as CitationStyle)}
                className="glass-input w-full px-3.5 py-2.5 text-base sm:text-sm rounded-xl"
              >
                <option value="APA7" className="bg-[#122218] text-[#F2F6EE]">APA Edisi ke-7</option>
                <option value="IEEE" className="bg-[#122218] text-[#F2F6EE]">IEEE (Bernomor)</option>
                <option value="Harvard" className="bg-[#122218] text-[#F2F6EE]">Harvard (Author-Date)</option>
                <option value="Chicago" className="bg-[#122218] text-[#F2F6EE]">Chicago (Catatan Kaki / Bibliografi)</option>
              </select>
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#D6E3D2] mb-1.5">
                Perguruan Tinggi
              </label>
              <input
                type="text"
                maxLength={160}
                value={university}
                onChange={(e) => setUniversity(e.target.value)}
                placeholder="Universitas Indonesia"
                className="glass-input w-full px-3.5 py-2.5 text-base sm:text-sm rounded-xl"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#D6E3D2] mb-1.5">Fakultas</label>
              <input
                type="text"
                maxLength={160}
                value={faculty}
                onChange={(e) => setFaculty(e.target.value)}
                placeholder="Ilmu Komputer"
                className="glass-input w-full px-3.5 py-2.5 text-base sm:text-sm rounded-xl"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#D6E3D2] mb-1.5">
                Program Studi
              </label>
              <input
                type="text"
                maxLength={160}
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                placeholder="Sistem Informasi"
                className="glass-input w-full px-3.5 py-2.5 text-base sm:text-sm rounded-xl"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#D6E3D2] mb-1.5">
                {docType === 'makalah'
                  ? 'Dosen Pengampu'
                  : docType === 'jurnal'
                  ? 'Dosen / Pembimbing'
                  : 'Dosen Pembimbing I'}
              </label>
              <input
                type="text"
                maxLength={160}
                value={advisor1}
                onChange={(e) => setAdvisor1(e.target.value)}
                placeholder="Dr. Nama Dosen, M.Kom."
                className="glass-input w-full px-3.5 py-2.5 text-base sm:text-sm rounded-xl"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#D6E3D2] mb-1.5">
                {docType === 'makalah'
                  ? 'Mata Kuliah'
                  : docType === 'jurnal'
                  ? 'Jurnal Tujuan'
                  : 'Dosen Pembimbing II'}
              </label>
              <input
                type="text"
                maxLength={160}
                value={advisor2}
                onChange={(e) => setAdvisor2(e.target.value)}
                placeholder="Opsional"
                className="glass-input w-full px-3.5 py-2.5 text-base sm:text-sm rounded-xl"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#D6E3D2] mb-1.5">Tahun</label>
              <input
                type="text"
                maxLength={10}
                value={year}
                onChange={(e) => setYear(e.target.value)}
                className="glass-input w-full px-3.5 py-2.5 text-base sm:text-sm font-mono tabular-nums rounded-xl"
              />
            </div>
          </div>

          {/* Item #7 & #11-#12: Cover Logo Kampus + Paper Size A4 & Margins */}
          <div className="glass-subpanel rounded-2xl p-4 space-y-4 border border-white/10">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/10 pb-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#F2F6EE]">
                <Ruler className="w-4 h-4 text-[#CFE0BE]" />
                <span>Ukuran Kertas, Margin &amp; Logo Kampus Cover</span>
              </div>
              <span className="text-[11px] font-mono text-[#AFC2B2]">
                {paperSize} · Atas {marginTop} / Kiri {marginLeft} / Kanan {marginRight} / Bawah {marginBottom} cm
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-[#AFC2B2] mb-1">Kertas</label>
                <select
                  value={paperSize}
                  onChange={(e) => setPaperSize(e.target.value === 'Letter' ? 'Letter' : 'A4')}
                  className="glass-input w-full px-2.5 py-2 text-xs rounded-lg"
                >
                  <option value="A4" className="bg-[#122218]">A4 (21 × 29,7 cm)</option>
                  <option value="Letter" className="bg-[#122218]">Letter</option>
                </select>
              </div>
              {[
                { label: 'Atas (cm)', val: marginTop, set: setMarginTop },
                { label: 'Kiri (cm)', val: marginLeft, set: setMarginLeft },
                { label: 'Kanan (cm)', val: marginRight, set: setMarginRight },
                { label: 'Bawah (cm)', val: marginBottom, set: setMarginBottom },
              ].map((m) => (
                <div key={m.label}>
                  <label className="block text-[11px] font-semibold text-[#AFC2B2] mb-1">
                    {m.label}
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min={0.5}
                    max={8}
                    value={m.val}
                    onChange={(e) => m.set(Number(e.target.value) || 3)}
                    className="glass-input w-full px-2.5 py-2 text-xs font-mono rounded-lg"
                  />
                </div>
              ))}
            </div>

            <div className="grid sm:grid-cols-12 gap-3 items-center pt-1 border-t border-white/10">
              <div className="sm:col-span-7 space-y-2.5">
                <div className="text-xs font-semibold text-[#D6E3D2]">
                  Logo Kampus Cover {docType === 'makalah' ? 'Makalah' : '(Opsional)'}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="btn-glass px-3.5 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer min-h-[38px]">
                    <ImagePlus className="w-3.5 h-3.5 text-[#CFE0BE]" />
                    <span>{coverLogoDataUrl ? 'Ganti Logo Kampus' : 'Upload Logo Kampus'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleCoverLogoUpload}
                      className="sr-only"
                    />
                  </label>
                  {coverLogoDataUrl && (
                    <button
                      type="button"
                      onClick={() => setCoverLogoDataUrl('')}
                      className="inline-flex items-center gap-1 px-2.5 py-2 text-xs text-red-300 hover:bg-red-950/40 rounded-lg cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Hapus
                    </button>
                  )}
                </div>

                {coverLogoDataUrl && (
                  <div className="grid grid-cols-2 gap-2.5 pt-1">
                    <div>
                      <label className="block text-[11px] text-[#AFC2B2] mb-1">
                        Ukuran Logo ({coverLogoSizePx}px)
                      </label>
                      <input
                        type="range"
                        min={48}
                        max={160}
                        step={4}
                        value={coverLogoSizePx}
                        onChange={(e) => setCoverLogoSizePx(Number(e.target.value))}
                        className="w-full accent-[#CFE0BE]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#AFC2B2] mb-1">Posisi di Cover</label>
                      <select
                        value={coverLogoPosition}
                        onChange={(e) => setCoverLogoPosition(e.target.value as CoverLogoPosition)}
                        className="glass-input w-full px-2.5 py-1.5 text-xs rounded-lg"
                      >
                        <option value="above_title" className="bg-[#122218]">Di Atas Judul</option>
                        <option value="below_title" className="bg-[#122218]">Di Bawah Judul</option>
                        <option value="below_author" className="bg-[#122218]">Di Bawah Penulis</option>
                      </select>
                    </div>
                  </div>
                )}

                {logoError && <div className="text-[11px] text-red-300">{logoError}</div>}
              </div>

              <div className="sm:col-span-5">
                <div className="rounded-xl bg-[#F6F5F0] text-[#17261C] p-3 text-center space-y-1.5 shadow-inner border border-white/20">
                  <div className="text-[9px] uppercase tracking-widest font-semibold text-[#3B5242]">
                    Pratinjau Cover {paperSize}
                  </div>
                  {coverLogoDataUrl && coverLogoPosition === 'above_title' && (
                    <img
                      src={coverLogoDataUrl}
                      alt="Logo Kampus"
                      style={{ width: Math.max(22, Math.round(coverLogoSizePx * 0.34)) }}
                      className="mx-auto object-contain"
                    />
                  )}
                  <div className="text-[10px] font-bold leading-tight line-clamp-2">
                    {(title || 'JUDUL NASKAH AKADEMIK').toUpperCase()}
                  </div>
                  {coverLogoDataUrl && coverLogoPosition === 'below_title' && (
                    <img
                      src={coverLogoDataUrl}
                      alt="Logo Kampus"
                      style={{ width: Math.max(22, Math.round(coverLogoSizePx * 0.34)) }}
                      className="mx-auto object-contain"
                    />
                  )}
                  <div className="text-[9px] text-[#3B5242]">
                    {authorName || 'Nama Mahasiswa'}
                  </div>
                  {coverLogoDataUrl && coverLogoPosition === 'below_author' && (
                    <img
                      src={coverLogoDataUrl}
                      alt="Logo Kampus"
                      style={{ width: Math.max(22, Math.round(coverLogoSizePx * 0.34)) }}
                      className="mx-auto object-contain"
                    />
                  )}
                  <div className="text-[9px] font-semibold">
                    {(university || 'NAMA KAMPUS').toUpperCase()} · {year}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-white/10 pb-safe">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 text-sm font-medium text-[#AFC2B2] hover:text-[#F2F6EE] cursor-pointer min-h-[44px]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="btn-sage px-5 py-2.5 text-sm rounded-full disabled:opacity-60 cursor-pointer min-h-[44px] inline-flex items-center gap-2"
            >
              {submitting ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>{submitStatusText || 'Menyimpan...'}</span>
                </>
              ) : mode === 'create' ? (
                docType === 'makalah' ? (
                  autoGenerateSinta ? (
                    'Buat Makalah Otomatis'
                  ) : (
                    'Buat Makalah Baru'
                  )
                ) : docType === 'jurnal' ? (
                  autoGenerateSinta ? (
                    'Buat Jurnal Otomatis (SINTA)'
                  ) : (
                    'Buat Artikel Jurnal'
                  )
                ) : (
                  'Buat Naskah Skripsi'
                )
              ) : (
                'Simpan Perubahan'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
