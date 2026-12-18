import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { BookMarked, Check, FileText, RefreshCw, Ruler, Trash2, Upload } from 'lucide-react';
import {
  CAMPUS_TEMPLATES,
  CHAPTER_LABELS,
  CHAPTER_ORDER,
  customDocToCampusTemplate,
} from '../data/campusTemplates';
import type { CitationStyle, CustomTemplateDoc, ReferenceMode, Thesis } from '../types/thesis';
import { saveTemplateDocx } from '../utils/templateDocxStore';

interface TemplatesViewProps {
  activeThesis: Thesis | null;
  customTemplates: CustomTemplateDoc[];
  onApplyTemplate?: (
    templateId: string,
    citationStyle: CitationStyle,
    referenceMode?: ReferenceMode,
    marginOverrides?: {
      paperSize?: 'A4' | 'Letter';
      marginTop?: number;
      marginLeft?: number;
      marginBottom?: number;
      marginRight?: number;
    }
  ) => Promise<void>;
  onSaveCustomTemplate: (input: {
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
  onDeleteCustomTemplate: (templateId: string) => Promise<void>;
  isAuthenticated: boolean;
  onRequireSignIn: () => void;
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve(base64);
    };
    reader.onerror = () => reject(new Error('Gagal membaca file dari perangkat.'));
    reader.readAsDataURL(file);
  });
}

export function TemplatesView({
  activeThesis,
  customTemplates,
  onApplyTemplate,
  onSaveCustomTemplate,
  onDeleteCustomTemplate,
  isAuthenticated,
  onRequireSignIn,
}: TemplatesViewProps) {
  const allTemplates = useMemo(
    () => [...customTemplates.map(customDocToCampusTemplate), ...CAMPUS_TEMPLATES],
    [customTemplates]
  );

  const [selectedId, setSelectedId] = useState(activeThesis?.templateId || CAMPUS_TEMPLATES[0].id);
  const [applying, setApplying] = useState(false);
  const [appliedNotice, setAppliedNotice] = useState<string | null>(null);
  const [applyError, setApplyError] = useState<string | null>(null);

  useEffect(() => {
    if (activeThesis?.templateId) {
      setSelectedId(activeThesis.templateId);
    }
  }, [activeThesis?.id, activeThesis?.templateId]);

  // Upload custom campus/journal template state
  const [showUploadPanel, setShowUploadPanel] = useState(false);
  const [customTitleInput, setCustomTitleInput] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [draftCustom, setDraftCustom] = useState<{
    name: string;
    shortName: string;
    city: string;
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
    columnCount: 1 | 2;
    highlightsText: string;
    sectionGuide: string;
    sourceFileName: string;
    docxBase64?: string;
  } | null>(null);
  const [savingCustom, setSavingCustom] = useState(false);

  const selectedTemplate =
    allTemplates.find((t) => t.id === selectedId) || allTemplates[0];

  const handleApply = async () => {
    if (!isAuthenticated) {
      onRequireSignIn();
      return;
    }
    if (!onApplyTemplate || !activeThesis) return;
    setApplying(true);
    setAppliedNotice(null);
    setApplyError(null);
    try {
      await onApplyTemplate(
        selectedTemplate.id,
        selectedTemplate.citationStyle,
        selectedTemplate.referenceMode,
        {
          paperSize: selectedTemplate.paperSize,
          marginTop: selectedTemplate.marginsCm.top,
          marginLeft: selectedTemplate.marginsCm.left,
          marginBottom: selectedTemplate.marginsCm.bottom,
          marginRight: selectedTemplate.marginsCm.right,
        }
      );
      setAppliedNotice(`Pedoman ${selectedTemplate.shortName} berhasil diterapkan pada naskah aktif.`);
    } catch (err) {
      setApplyError(err instanceof Error ? err.message : 'Gagal menerapkan template pada naskah.');
    } finally {
      setApplying(false);
    }
  };

  const handleFileSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!isAuthenticated) {
      onRequireSignIn();
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setUploadError('Ukuran file template maksimal 8 MB.');
      return;
    }

    setUploading(true);
    setUploadError(null);
    setDraftCustom(null);
    try {
      const base64Data = await readFileAsBase64(file);
      const res = await fetch('/api/templates/parse-upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: file.name,
          mimeType: file.type,
          base64Data,
          customName: customTitleInput.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal memproses file template.');
      }
      setDraftCustom({
        name: data.name || customTitleInput.trim() || file.name.replace(/\.[^.]+$/, ''),
        shortName: (data.shortName || 'KAMPUS').slice(0, 20),
        city: data.city || 'Kampus Sendiri',
        citationStyle: data.citationStyle || 'APA7',
        referenceMode: data.referenceMode === 'catatan_kaki' ? 'catatan_kaki' : 'sitasi',
        fontFamily: data.fontFamily || 'Times New Roman',
        fontSizePt: Number(data.fontSizePt) || 12,
        lineSpacing: Number(data.lineSpacing) || 1.5,
        marginTop: Number(data.marginTop) || 3,
        marginLeft: Number(data.marginLeft) || 4,
        marginBottom: Number(data.marginBottom) || 3,
        marginRight: Number(data.marginRight) || 3,
        paperSize: data.paperSize === 'Letter' ? 'Letter' : 'A4',
        columnCount: Number(data.columnCount) === 2 ? 2 : 1,
        highlightsText: Array.isArray(data.highlights) ? data.highlights.join('\n') : '',
        sectionGuide: data.sectionGuide || '',
        sourceFileName: file.name,
        docxBase64: file.name.toLowerCase().endsWith('.docx') ? base64Data : undefined,
      });
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Gagal mengekstrak template.');
    } finally {
      setUploading(false);
    }
  };

  const handleSaveExtractedTemplate = async (e: FormEvent) => {
    e.preventDefault();
    if (!draftCustom) return;
    setSavingCustom(true);
    setUploadError(null);
    try {
      const { docxBase64, ...templatePayload } = draftCustom;
      const savedId = await onSaveCustomTemplate(templatePayload);
      if (savedId) {
        if (docxBase64) {
          await saveTemplateDocx(savedId, docxBase64);
        }
        setSelectedId(savedId);
        if (activeThesis && onApplyTemplate) {
          await onApplyTemplate(savedId, draftCustom.citationStyle, draftCustom.referenceMode, {
            paperSize: draftCustom.paperSize,
            marginTop: draftCustom.marginTop,
            marginLeft: draftCustom.marginLeft,
            marginBottom: draftCustom.marginBottom,
            marginRight: draftCustom.marginRight,
          });
          setAppliedNotice(`Template "${draftCustom.name}" tersimpan dan langsung diterapkan.`);
        }
      }
      setDraftCustom(null);
      setShowUploadPanel(false);
      setCustomTitleInput('');
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Gagal menyimpan template ke database.');
    } finally {
      setSavingCustom(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#F2F6EE]">
            Pedoman Template Kampus & Jurnal
          </h1>
          <p className="text-xs sm:text-sm text-[#AFC2B2] mt-1">
            Gunakan template standar nasional atau unggah template jurnal/skripsi dari kampus Anda sendiri (.docx / .pdf / .txt).
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (!isAuthenticated) {
              onRequireSignIn();
              return;
            }
            setShowUploadPanel((v) => !v);
          }}
          className="btn-sage inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs sm:text-sm whitespace-nowrap shrink-0 cursor-pointer min-h-[44px]"
        >
          <Upload className="w-4 h-4" />
          <span>{showUploadPanel ? 'Tutup Form Unggah' : 'Unggah Template Kampus'}</span>
        </button>
      </div>

      {/* Upload Custom Campus/Journal Template Panel */}
      {showUploadPanel && (
        <div className="glass-panel rounded-3xl p-5 sm:p-6 space-y-5 animate-glass-enter">
          <div className="border-b border-white/10 pb-3">
            <h2 className="font-serif text-xl font-semibold text-[#F2F6EE]">
              Unggah File Template Jurnal atau Pedoman Kampus (.docx, .pdf, .txt)
            </h2>
            <p className="text-xs text-[#AFC2B2] mt-0.5">
              AI akan membaca margin, jenis font, spasi, gaya sitasi, mode catatan kaki/sitasi, serta susunan bab dari file kampus Anda secara otomatis.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 gap-4 items-end">
            <div>
              <label className="block text-xs font-semibold text-[#D6E3D2] mb-1.5">
                Nama Jurnal / Kampus (Opsional)
              </label>
              <input
                type="text"
                value={customTitleInput}
                onChange={(e) => setCustomTitleInput(e.target.value)}
                placeholder="Contoh: Jurnal Informatika UNPAD / Pedoman TA UNS"
                className="glass-input w-full px-3.5 py-2.5 text-base sm:text-sm rounded-xl"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#D6E3D2] mb-1.5">
                Pilih File Template (.docx / .pdf / .txt)
              </label>
              <label className="flex items-center justify-center gap-2 px-4 py-2.5 border border-dashed border-[#CFE0BE]/45 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold text-[#CFE0BE] cursor-pointer min-h-[44px]">
                {uploading ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Mengekstrak Pedoman Template...</span>
                  </>
                ) : (
                  <>
                    <Upload className="w-4 h-4" />
                    <span>Pilih File dari Perangkat (Maks 8 MB)</span>
                  </>
                )}
                <input
                  type="file"
                  accept=".docx,.pdf,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
                  onChange={(e) => void handleFileSelected(e)}
                  disabled={uploading}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          {uploadError && (
            <div className="p-3 rounded-xl bg-red-950/50 border border-red-400/30 text-xs text-red-200">
              {uploadError}
            </div>
          )}

          {draftCustom && (
            <form
              onSubmit={handleSaveExtractedTemplate}
              className="p-4 sm:p-5 rounded-2xl glass-subpanel space-y-4 animate-glass-enter"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#F2F6EE]">
                  Hasil Ekstraksi Template ({draftCustom.sourceFileName})
                </h3>
                <span className="text-xs text-[#CFE0BE] font-medium">Siap Disimpan</span>
              </div>

              <div className="grid sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-[#AFC2B2] mb-1">
                    Nama Template
                  </label>
                  <input
                    type="text"
                    required
                    value={draftCustom.name}
                    onChange={(e) => setDraftCustom({ ...draftCustom, name: e.target.value })}
                    className="glass-input w-full px-3 py-2 text-base sm:text-xs rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#AFC2B2] mb-1">
                    Singkatan
                  </label>
                  <input
                    type="text"
                    required
                    value={draftCustom.shortName}
                    onChange={(e) => setDraftCustom({ ...draftCustom, shortName: e.target.value })}
                    className="glass-input w-full px-3 py-2 text-base sm:text-xs rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#AFC2B2] mb-1">
                    Gaya Sitasi
                  </label>
                  <select
                    value={draftCustom.citationStyle}
                    onChange={(e) =>
                      setDraftCustom({
                        ...draftCustom,
                        citationStyle: e.target.value as CitationStyle,
                      })
                    }
                    className="glass-input w-full px-2.5 py-2 text-base sm:text-xs rounded-lg"
                  >
                    <option value="APA7" className="bg-[#122218]">APA 7</option>
                    <option value="IEEE" className="bg-[#122218]">IEEE</option>
                    <option value="Harvard" className="bg-[#122218]">Harvard</option>
                    <option value="Chicago" className="bg-[#122218]">Chicago</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#AFC2B2] mb-1">
                    Mode Rujukan
                  </label>
                  <select
                    value={draftCustom.referenceMode}
                    onChange={(e) =>
                      setDraftCustom({
                        ...draftCustom,
                        referenceMode: e.target.value as ReferenceMode,
                      })
                    }
                    className="glass-input w-full px-2.5 py-2 text-base sm:text-xs rounded-lg"
                  >
                    <option value="sitasi" className="bg-[#122218]">Sitasi Saja</option>
                    <option value="catatan_kaki" className="bg-[#122218]">Catatan Kaki</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#AFC2B2] mb-1">
                    Font & Ukuran
                  </label>
                  <div className="flex gap-1">
                    <input
                      type="text"
                      value={draftCustom.fontFamily}
                      onChange={(e) =>
                        setDraftCustom({ ...draftCustom, fontFamily: e.target.value })
                      }
                      className="glass-input flex-1 min-w-0 px-2 py-2 text-base sm:text-xs rounded-lg"
                    />
                    <input
                      type="number"
                      min={8}
                      max={20}
                      value={draftCustom.fontSizePt}
                      onChange={(e) =>
                        setDraftCustom({ ...draftCustom, fontSizePt: Number(e.target.value) })
                      }
                      className="glass-input w-14 px-2 py-2 text-base sm:text-xs font-mono rounded-lg"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#AFC2B2] mb-1">
                    Spasi & Kertas
                  </label>
                  <div className="flex gap-1">
                    <input
                      type="number"
                      step="0.1"
                      min={1}
                      max={3}
                      value={draftCustom.lineSpacing}
                      onChange={(e) =>
                        setDraftCustom({ ...draftCustom, lineSpacing: Number(e.target.value) })
                      }
                      className="glass-input w-16 px-2 py-2 text-base sm:text-xs font-mono rounded-lg"
                    />
                    <select
                      value={draftCustom.paperSize}
                      onChange={(e) =>
                        setDraftCustom({
                          ...draftCustom,
                          paperSize: e.target.value as 'A4' | 'Letter',
                        })
                      }
                      className="glass-input flex-1 px-2 py-2 text-base sm:text-xs rounded-lg"
                    >
                      <option value="A4" className="bg-[#122218]">A4</option>
                      <option value="Letter" className="bg-[#122218]">Letter</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                {[
                  { label: 'Atas (cm)', key: 'marginTop' as const },
                  { label: 'Kiri (cm)', key: 'marginLeft' as const },
                  { label: 'Bawah (cm)', key: 'marginBottom' as const },
                  { label: 'Kanan (cm)', key: 'marginRight' as const },
                ].map((m) => (
                  <div key={m.key}>
                    <label className="block text-[11px] font-semibold text-[#AFC2B2] mb-1">
                      {m.label}
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      min={0.5}
                      max={8}
                      value={draftCustom[m.key]}
                      onChange={(e) =>
                        setDraftCustom({ ...draftCustom, [m.key]: Number(e.target.value) })
                      }
                      className="glass-input w-full px-2.5 py-2 text-base sm:text-xs font-mono rounded-lg"
                    />
                  </div>
                ))}
                <div>
                  <label className="block text-[11px] font-semibold text-[#AFC2B2] mb-1">
                    Kolom Jurnal
                  </label>
                  <select
                    value={draftCustom.columnCount}
                    onChange={(e) =>
                      setDraftCustom({
                        ...draftCustom,
                        columnCount: Number(e.target.value) === 2 ? 2 : 1,
                      })
                    }
                    className="glass-input w-full px-2.5 py-2 text-base sm:text-xs rounded-lg"
                  >
                    <option value={1} className="bg-[#122218]">1 Kolom</option>
                    <option value={2} className="bg-[#122218]">2 Kolom</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#AFC2B2] mb-1">
                  Panduan Struktur Bagian Template
                </label>
                <textarea
                  rows={2}
                  value={draftCustom.sectionGuide}
                  onChange={(e) => setDraftCustom({ ...draftCustom, sectionGuide: e.target.value })}
                  className="glass-input w-full px-3 py-2 text-base sm:text-xs rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDraftCustom(null)}
                  className="px-3 py-2 text-xs text-[#AFC2B2] hover:text-[#F2F6EE] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingCustom}
                  className="btn-sage px-5 py-2 text-xs rounded-full disabled:opacity-60 cursor-pointer min-h-[40px]"
                >
                  {savingCustom ? 'Menyimpan...' : 'Simpan & Gunakan Template'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 space-y-3">
          {allTemplates.map((tpl) => {
            const isSelected = tpl.id === selectedId;
            const isActiveOnThesis = activeThesis?.templateId === tpl.id;
            return (
              <div
                key={tpl.id}
                className={`p-4 rounded-2xl border transition-all duration-150 ${
                  isSelected
                    ? 'glass-panel border-[#CFE0BE]/60'
                    : 'glass-subpanel hover:bg-white/8'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedId(tpl.id);
                      setAppliedNotice(null);
                    }}
                    className="text-left flex-1 min-w-0 cursor-pointer"
                  >
                    <h3 className="text-sm font-semibold text-[#F2F6EE]">
                      {tpl.isCustom ? `Unggahan: ${tpl.name}` : tpl.name}
                    </h3>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#AFC2B2] mt-1">
                      <span>{tpl.city}</span>
                      <span aria-hidden="true">·</span>
                      <span>{tpl.citationStyle}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {tpl.referenceMode === 'catatan_kaki' ? 'Catatan Kaki' : 'Sitasi Teks'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">Spasi {tpl.lineSpacing}</span>
                    </div>
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {isActiveOnThesis && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#CFE0BE]">
                        <Check className="w-3.5 h-3.5" />
                        Aktif
                      </span>
                    )}
                    {tpl.isCustom && (
                      <button
                        type="button"
                        onClick={() => void onDeleteCustomTemplate(tpl.id)}
                        className="p-2 text-[#AFC2B2] hover:text-red-300 rounded-lg hover:bg-red-950/40 cursor-pointer"
                        aria-label={`Hapus template ${tpl.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="lg:col-span-7 glass-panel rounded-3xl p-5 sm:p-6 space-y-6 animate-glass-enter">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-4">
            <div>
              <h2 className="font-serif text-2xl font-semibold text-[#F2F6EE]">
                {selectedTemplate.name}
              </h2>
              <p className="text-xs text-[#AFC2B2] mt-1">
                {selectedTemplate.paperSize} · {selectedTemplate.columnCount === 2 ? '2 Kolom' : '1 Kolom'} ·{' '}
                {selectedTemplate.fontFamily} {selectedTemplate.fontSizePt} pt · Sitasi{' '}
                {selectedTemplate.citationStyle} ·{' '}
                {selectedTemplate.referenceMode === 'catatan_kaki'
                  ? 'Mode Catatan Kaki'
                  : 'Mode Sitasi Saja'}
              </p>
            </div>
            <button
              type="button"
              onClick={handleApply}
              disabled={
                applying ||
                (Boolean(activeThesis) && activeThesis?.templateId === selectedTemplate.id)
              }
              className="btn-sage px-5 py-2.5 text-xs sm:text-sm rounded-full disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer min-h-[44px]"
            >
              {!isAuthenticated
                ? 'Masuk untuk Menerapkan'
                : activeThesis?.templateId === selectedTemplate.id
                ? 'Sedang Digunakan'
                : applying
                ? 'Menerapkan...'
                : 'Terapkan ke Naskah Aktif'}
            </button>
          </div>

          {applyError && (
            <div className="p-3.5 rounded-xl bg-red-950/50 border border-red-400/30 text-xs sm:text-sm text-red-200">
              {applyError}
            </div>
          )}

          {appliedNotice && (
            <div className="p-3.5 rounded-xl bg-[#CFE0BE]/15 border border-[#CFE0BE]/35 text-xs sm:text-sm text-[#F2F6EE] flex items-center gap-2">
              <Check className="w-4 h-4 text-[#CFE0BE] shrink-0" />
              <span>{appliedNotice}</span>
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="p-4 rounded-2xl glass-subpanel space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#F2F6EE]">
                <Ruler className="w-4 h-4 text-[#CFE0BE]" />
                <span>Spesifikasi Margin & Kertas</span>
              </div>
              <div className="grid grid-cols-2 gap-y-1.5 text-xs text-[#AFC2B2] pt-1">
                <span>Margin Atas:</span>
                <span className="font-mono tabular-nums text-right text-[#F2F6EE]">
                  {selectedTemplate.marginsCm.top} cm
                </span>
                <span>Margin Kiri:</span>
                <span className="font-mono tabular-nums text-right text-[#F2F6EE]">
                  {selectedTemplate.marginsCm.left} cm
                </span>
                <span>Margin Bawah:</span>
                <span className="font-mono tabular-nums text-right text-[#F2F6EE]">
                  {selectedTemplate.marginsCm.bottom} cm
                </span>
                <span>Margin Kanan:</span>
                <span className="font-mono tabular-nums text-right text-[#F2F6EE]">
                  {selectedTemplate.marginsCm.right} cm
                </span>
              </div>
            </div>

            <div className="p-4 rounded-2xl glass-subpanel space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#F2F6EE]">
                <BookMarked className="w-4 h-4 text-[#CFE0BE]" />
                <span>Ketentuan Utama Template</span>
              </div>
              <ul className="space-y-1.5 text-xs text-[#AFC2B2] pt-1">
                {selectedTemplate.highlights.map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <span className="text-[#CFE0BE] mt-0.5">•</span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {selectedTemplate.sectionGuide && (
            <div className="p-4 rounded-2xl glass-subpanel space-y-1.5">
              <div className="text-xs font-semibold text-[#F2F6EE]">
                Panduan Struktur dari Dokumen Unggahan ({selectedTemplate.sourceFileName})
              </div>
              <p className="text-xs text-[#AFC2B2] leading-relaxed whitespace-pre-line">
                {selectedTemplate.sectionGuide}
              </p>
            </div>
          )}

          <div className="space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#F2F6EE]">
              <FileText className="w-4 h-4 text-[#CFE0BE]" />
              <span>Struktur Bab Standar (Abstrak & Bab I–V)</span>
            </div>

            <div className="divide-y divide-white/10 glass-subpanel rounded-2xl">
              {CHAPTER_ORDER.map((key) => {
                const g = selectedTemplate.chapterGuidelines[key];
                return (
                  <div key={key} className="p-3.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[#F2F6EE]">{CHAPTER_LABELS[key]}</span>
                      <span className="text-xs font-mono tabular-nums text-[#CFE0BE]">
                        Target ~{g.targetWords.toLocaleString('id-ID')} kata
                      </span>
                    </div>
                    <p className="text-xs text-[#AFC2B2]">{g.sections.join(' · ')}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
