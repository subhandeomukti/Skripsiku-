import { useEffect, useMemo, useState, type FormEvent } from 'react';
import DOMPurify from 'dompurify';
import {
  ArrowDown,
  ArrowUp,
  Download,
  Eye,
  EyeOff,
  Layers,
  Palette,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { Thesis, ThesisDiagram } from '../types/thesis';

interface DiagramLayersViewProps {
  activeThesis: Thesis | null;
  diagrams: ThesisDiagram[];
  isAuthenticated: boolean;
  onRequireSignIn: () => void;
  onSaveDiagram: (
    thesisId: string,
    input: { id?: string; title: string; diagramType: string; svgMarkup: string }
  ) => Promise<string | undefined>;
  onDeleteDiagram: (thesisId: string, diagramId: string) => Promise<void>;
}

const STARTER_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 520" width="900" height="520">
  <g id="layer-latar" data-layer-name="Latar Kanvas">
    <rect x="0" y="0" width="900" height="520" fill="#FFFFFF" />
    <rect x="24" y="24" width="852" height="472" rx="14" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="2" />
  </g>
  <g id="layer-panah-relasi" data-layer-name="Panah Alur Relasi">
    <line x1="280" y1="165" x2="350" y2="235" stroke="#1E3A8A" stroke-width="2.5" />
    <line x1="280" y1="355" x2="350" y2="285" stroke="#1E3A8A" stroke-width="2.5" />
    <line x1="550" y1="260" x2="620" y2="260" stroke="#0F766E" stroke-width="2.5" />
  </g>
  <g id="layer-variabel-x" data-layer-name="Variabel Independen (X)">
    <rect x="70" y="120" width="210" height="90" rx="10" fill="#DBEAFE" stroke="#1D4ED8" stroke-width="2" />
    <rect x="70" y="310" width="210" height="90" rx="10" fill="#DBEAFE" stroke="#1D4ED8" stroke-width="2" />
  </g>
  <g id="layer-variabel-mediasi" data-layer-name="Variabel Mediasi (Z)">
    <rect x="350" y="215" width="200" height="90" rx="10" fill="#FEF3C7" stroke="#B45309" stroke-width="2" />
  </g>
  <g id="layer-variabel-y" data-layer-name="Variabel Dependen (Y)">
    <rect x="620" y="215" width="210" height="90" rx="10" fill="#D1FAE5" stroke="#047857" stroke-width="2" />
  </g>
  <g id="layer-label-teks" data-layer-name="Label Teks Konseptual">
    <text x="450" y="64" text-anchor="middle" font-family="Plus Jakarta Sans, sans-serif" font-size="20" font-weight="700" fill="#0F172A">Kerangka Pemikiran Penelitian</text>
    <text x="175" y="160" text-anchor="middle" font-family="Plus Jakarta Sans, sans-serif" font-size="14" font-weight="600" fill="#1E3A8A">Kualitas Sistem (X1)</text>
    <text x="175" y="182" text-anchor="middle" font-family="Plus Jakarta Sans, sans-serif" font-size="12" fill="#334155">Indikator Keandalan</text>
    <text x="175" y="350" text-anchor="middle" font-family="Plus Jakarta Sans, sans-serif" font-size="14" font-weight="600" fill="#1E3A8A">Literasi Akademik (X2)</text>
    <text x="175" y="372" text-anchor="middle" font-family="Plus Jakarta Sans, sans-serif" font-size="12" fill="#334155">Kompetensi Referensi</text>
    <text x="450" y="255" text-anchor="middle" font-family="Plus Jakarta Sans, sans-serif" font-size="14" font-weight="600" fill="#92400E">Efisiensi Penulisan (Z)</text>
    <text x="450" y="277" text-anchor="middle" font-family="Plus Jakarta Sans, sans-serif" font-size="12" fill="#78350F">Mediasi Proses</text>
    <text x="725" y="255" text-anchor="middle" font-family="Plus Jakarta Sans, sans-serif" font-size="14" font-weight="600" fill="#065F46">Kualitas Skripsi (Y)</text>
    <text x="725" y="277" text-anchor="middle" font-family="Plus Jakarta Sans, sans-serif" font-size="12" fill="#047857">Luaran Tervalidasi</text>
  </g>
</svg>`;

interface ParsedLayer {
  index: number;
  id: string;
  name: string;
  visible: boolean;
  primaryFill: string;
}

interface ParsedTextNode {
  index: number;
  text: string;
}

function sanitizeSvg(rawSvg: string): string {
  const clean = DOMPurify.sanitize(rawSvg, { USE_PROFILES: { svg: true } });
  const parser = new DOMParser();
  const doc = parser.parseFromString(clean, 'image/svg+xml');
  const svgEl = doc.querySelector('svg');
  if (!svgEl) return clean;
  if (!svgEl.getAttribute('viewBox')) {
    const w = parseFloat(svgEl.getAttribute('width') || '900') || 900;
    const h = parseFloat(svgEl.getAttribute('height') || '520') || 520;
    svgEl.setAttribute('viewBox', `0 0 ${w} ${h}`);
  }
  svgEl.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  return new XMLSerializer().serializeToString(svgEl);
}

function parseSvgStructure(svgMarkup: string): {
  layers: ParsedLayer[];
  texts: ParsedTextNode[];
} {
  const parser = new DOMParser();
  const doc = parser.parseFromString(svgMarkup, 'image/svg+xml');
  const svgEl = doc.querySelector('svg');
  if (!svgEl) return { layers: [], texts: [] };

  const groupNodes = Array.from(svgEl.children).filter((el) => el.tagName.toLowerCase() === 'g');
  const layers: ParsedLayer[] = groupNodes.map((g, idx) => {
    const id = g.getAttribute('id') || `layer-${idx + 1}`;
    const name = g.getAttribute('data-layer-name') || id.replace(/^layer-/, '').replace(/-/g, ' ');
    const display = g.getAttribute('display');
    const style = g.getAttribute('style') || '';
    const visible = display !== 'none' && !style.includes('display: none');
    const shape = g.querySelector('rect, circle, path, polygon, ellipse');
    const primaryFill = shape?.getAttribute('fill') || '#1E3A8A';
    return { index: idx, id, name, visible, primaryFill };
  });

  const textNodes = Array.from(svgEl.querySelectorAll('text'));
  const texts: ParsedTextNode[] = textNodes.map((t, idx) => ({
    index: idx,
    text: t.textContent || '',
  }));

  return { layers, texts };
}

export function DiagramLayersView({
  activeThesis,
  diagrams,
  isAuthenticated,
  onRequireSignIn,
  onSaveDiagram,
  onDeleteDiagram,
}: DiagramLayersViewProps) {
  const [title, setTitle] = useState('Kerangka Pemikiran Penelitian');
  const [diagramType, setDiagramType] = useState('kerangka_pemikiran');
  const [prompt, setPrompt] = useState('');
  const [svgMarkup, setSvgMarkup] = useState(() => sanitizeSvg(STARTER_SVG));
  const [activeDiagramId, setActiveDiagramId] = useState<string | undefined>(undefined);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [inspectorTab, setInspectorTab] = useState<'layers' | 'texts'>('layers');

  const safeSvg = useMemo(() => sanitizeSvg(svgMarkup), [svgMarkup]);
  const { layers, texts } = useMemo(() => parseSvgStructure(safeSvg), [safeSvg]);

  useEffect(() => {
    if (diagrams.length > 0 && !activeDiagramId) {
      const first = diagrams[0];
      setActiveDiagramId(first.id);
      setTitle(first.title);
      setDiagramType(first.diagramType);
      setSvgMarkup(sanitizeSvg(first.svgMarkup));
    }
  }, [diagrams, activeDiagramId]);

  const mutateSvgDom = (mutator: (svgEl: SVGSVGElement) => void) => {
    const parser = new DOMParser();
    const doc = parser.parseFromString(safeSvg, 'image/svg+xml');
    const svgEl = doc.querySelector('svg');
    if (!svgEl) return;
    mutator(svgEl);
    const serialized = new XMLSerializer().serializeToString(svgEl);
    setSvgMarkup(sanitizeSvg(serialized));
  };

  const handleToggleLayer = (layerIdx: number) => {
    mutateSvgDom((svgEl) => {
      const groups = Array.from(svgEl.children).filter((el) => el.tagName.toLowerCase() === 'g');
      const target = groups[layerIdx];
      if (!target) return;
      const isHidden = target.getAttribute('display') === 'none';
      if (isHidden) {
        target.removeAttribute('display');
      } else {
        target.setAttribute('display', 'none');
      }
    });
  };

  const handleMoveLayer = (layerIdx: number, direction: -1 | 1) => {
    mutateSvgDom((svgEl) => {
      const groups = Array.from(svgEl.children).filter((el) => el.tagName.toLowerCase() === 'g');
      const targetIdx = layerIdx + direction;
      if (targetIdx < 0 || targetIdx >= groups.length) return;
      const current = groups[layerIdx];
      const sibling = groups[targetIdx];
      if (direction === -1) {
        svgEl.insertBefore(current, sibling);
      } else {
        svgEl.insertBefore(sibling, current);
      }
    });
  };

  const handleRestyleLayer = (layerIdx: number, hexColor: string) => {
    mutateSvgDom((svgEl) => {
      const groups = Array.from(svgEl.children).filter((el) => el.tagName.toLowerCase() === 'g');
      const target = groups[layerIdx];
      if (!target) return;
      const shapes = target.querySelectorAll('rect, circle, path, polygon, ellipse');
      shapes.forEach((shape) => {
        const currentFill = shape.getAttribute('fill');
        if (currentFill && currentFill !== 'none') {
          shape.setAttribute('fill', hexColor);
        }
      });
    });
  };

  const handleUpdateText = (textIdx: number, nextValue: string) => {
    mutateSvgDom((svgEl) => {
      const textEls = Array.from(svgEl.querySelectorAll('text'));
      if (textEls[textIdx]) {
        textEls[textIdx].textContent = nextValue;
      }
    });
  };

  const handleGenerateDiagram = async (e: FormEvent) => {
    e.preventDefault();
    if (prompt.trim().length < 5) {
      setError('Jelaskan isi diagram minimal 5 karakter.');
      return;
    }
    setGenerating(true);
    setError(null);
    setSaveNotice(null);
    try {
      const res = await fetch('/api/ai/diagram-layers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, diagramType }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal membuat diagram.');
      }
      if (data.svgMarkup) {
        setActiveDiagramId(undefined);
        setTitle(data.title || 'Diagram Skripsi Baru');
        setSvgMarkup(sanitizeSvg(data.svgMarkup));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat diagram berlapis.');
    } finally {
      setGenerating(false);
    }
  };

  const handleSaveToProject = async () => {
    if (!isAuthenticated || !activeThesis) {
      onRequireSignIn();
      return;
    }
    setSaving(true);
    setError(null);
    setSaveNotice(null);
    try {
      const id = await onSaveDiagram(activeThesis.id, {
        id: activeDiagramId,
        title,
        diagramType,
        svgMarkup: safeSvg,
      });
      if (id) setActiveDiagramId(id);
      setSaveNotice('Diagram berlapis tersimpan ke naskah Anda.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan diagram ke naskah.');
    } finally {
      setSaving(false);
    }
  };

  const handleExportSvg = () => {
    const blob = new Blob([safeSvg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '_') || 'diagram_skripsi'}.svg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#F2F6EE]">
            Studio Diagram Berlapis (Editable SVG)
          </h1>
          <p className="text-xs sm:text-sm text-[#AFC2B2] mt-1">
            Buat kerangka pemikiran, alur penelitian, atau arsitektur sistem dengan lapisan SVG yang bisa diatur ulang, diubah teksnya, dan diekspor.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleExportSvg}
            className="btn-glass inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-full cursor-pointer whitespace-nowrap min-h-[42px]"
          >
            <Download className="w-3.5 h-3.5" />
            Unduh .SVG
          </button>
          <button
            type="button"
            onClick={() => void handleSaveToProject()}
            disabled={saving}
            className="btn-sage inline-flex items-center gap-1.5 px-4 py-2 text-xs rounded-full disabled:opacity-60 cursor-pointer whitespace-nowrap min-h-[42px]"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Menyimpan...' : 'Simpan ke Naskah'}
          </button>
        </div>
      </div>

      <form
        onSubmit={handleGenerateDiagram}
        className="glass-panel rounded-2xl p-4 sm:p-5 grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
      >
        <div className="md:col-span-3">
          <label className="block text-xs font-semibold text-[#D6E3D2] mb-1">Jenis Diagram</label>
          <select
            value={diagramType}
            onChange={(e) => setDiagramType(e.target.value)}
            className="glass-input w-full px-3 py-2.5 text-base sm:text-sm rounded-xl"
          >
            <option value="kerangka_pemikiran" className="bg-[#122218]">Kerangka Pemikiran (Bab II)</option>
            <option value="alur_penelitian" className="bg-[#122218]">Alur Penelitian / Flowchart (Bab III)</option>
            <option value="arsitektur_sistem" className="bg-[#122218]">Arsitektur Sistem (Bab III/IV)</option>
            <option value="model_hipotesis" className="bg-[#122218]">Model Hubungan Variabel</option>
          </select>
        </div>

        <div className="md:col-span-7">
          <label className="block text-xs font-semibold text-[#D6E3D2] mb-1">
            Deskripsi Diagram yang Diinginkan
          </label>
          <input
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Contoh: Alur metodologi waterfall dari studi literatur, pengumpulan data, hingga pengujian UAT"
            className="glass-input w-full px-3.5 py-2.5 text-base sm:text-sm rounded-xl"
          />
        </div>

        <div className="md:col-span-2">
          <button
            type="submit"
            disabled={generating}
            className="btn-sage w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm rounded-full disabled:opacity-60 cursor-pointer min-h-[44px]"
          >
            {generating ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            <span>{generating ? 'Membuat...' : 'Generate SVG'}</span>
          </button>
        </div>
      </form>

      {error && (
        <div className="p-3.5 rounded-2xl bg-red-950/50 border border-red-400/30 text-sm text-red-200">{error}</div>
      )}
      {saveNotice && (
        <div className="p-3.5 rounded-2xl bg-[#CFE0BE]/15 border border-[#CFE0BE]/35 text-sm text-[#F2F6EE]">
          {saveNotice}
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Main SVG Interactive Stage (Crisp white publication surface inside glass frame) */}
        <div className="lg:col-span-8 min-w-0 glass-panel rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="font-serif text-xl font-semibold text-[#F2F6EE] bg-transparent border-b border-transparent focus:border-white/30 focus:outline-none flex-1 min-w-0"
            />
            <span className="text-xs font-mono tabular-nums text-[#AFC2B2] shrink-0">
              {layers.length} layer · {texts.length} elemen teks
            </span>
          </div>

          <div
            className="w-full overflow-hidden bg-white rounded-xl p-2 sm:p-3 [&>svg]:!w-full [&>svg]:!h-auto [&>svg]:max-w-full [&>svg]:block"
            dangerouslySetInnerHTML={{ __html: safeSvg }}
          />

          {diagrams.length > 0 && (
            <div className="pt-2 border-t border-white/10 space-y-2">
              <span className="text-xs font-semibold text-[#AFC2B2]">Diagram Tersimpan di Naskah:</span>
              <div className="flex flex-wrap gap-2">
                {diagrams.map((d) => (
                  <div
                    key={d.id}
                    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs ${
                      d.id === activeDiagramId
                        ? 'border-[#CFE0BE] bg-[#CFE0BE]/15 text-[#F2F6EE] font-semibold'
                        : 'glass-subpanel text-[#AFC2B2]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setActiveDiagramId(d.id);
                        setTitle(d.title);
                        setDiagramType(d.diagramType);
                        setSvgMarkup(sanitizeSvg(d.svgMarkup));
                      }}
                      className="cursor-pointer"
                    >
                      {d.title}
                    </button>
                    <button
                      type="button"
                      onClick={() => activeThesis && void onDeleteDiagram(activeThesis.id, d.id)}
                      className="text-[#AFC2B2] hover:text-red-300 cursor-pointer"
                      aria-label={`Hapus ${d.title}`}
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right Layer & Text Inspector */}
        <aside className="lg:col-span-4 min-w-0 glass-panel rounded-2xl p-4 space-y-4">
          <div className="grid grid-cols-2 gap-1 p-1 glass-subpanel rounded-xl text-xs">
            <button
              type="button"
              onClick={() => setInspectorTab('layers')}
              className={`py-2 px-3 rounded-lg font-semibold cursor-pointer min-h-[40px] ${
                inspectorTab === 'layers' ? 'bg-[#CFE0BE] text-[#0E1E14]' : 'text-[#AFC2B2]'
              }`}
            >
              Lapisan ({layers.length})
            </button>
            <button
              type="button"
              onClick={() => setInspectorTab('texts')}
              className={`py-2 px-3 rounded-lg font-semibold cursor-pointer min-h-[40px] ${
                inspectorTab === 'texts' ? 'bg-[#CFE0BE] text-[#0E1E14]' : 'text-[#AFC2B2]'
              }`}
            >
              Edit Teks ({texts.length})
            </button>
          </div>

          {inspectorTab === 'layers' && (
            <div className="space-y-2.5 max-h-[520px] overflow-y-auto pr-1">
              {layers.length === 0 ? (
                <p className="text-xs text-[#AFC2B2] py-4 text-center">
                  Tidak ada grup &lt;g&gt; terdeteksi pada SVG ini.
                </p>
              ) : (
                layers.map((layer) => (
                  <div
                    key={`${layer.id}_${layer.index}`}
                    className="p-3 rounded-xl glass-subpanel space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Layers className="w-3.5 h-3.5 text-[#CFE0BE] shrink-0" />
                        <span className="text-xs font-semibold text-[#F2F6EE] truncate">
                          {layer.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleToggleLayer(layer.index)}
                          className="p-1.5 text-[#AFC2B2] hover:text-[#F2F6EE] cursor-pointer"
                          title={layer.visible ? 'Sembunyikan layer' : 'Tampilkan layer'}
                        >
                          {layer.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveLayer(layer.index, -1)}
                          disabled={layer.index === 0}
                          className="p-1.5 text-[#AFC2B2] hover:text-[#F2F6EE] disabled:opacity-30 cursor-pointer"
                          title="Geser ke bawah urutan render"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveLayer(layer.index, 1)}
                          disabled={layer.index === layers.length - 1}
                          className="p-1.5 text-[#AFC2B2] hover:text-[#F2F6EE] disabled:opacity-30 cursor-pointer"
                          title="Geser ke atas urutan render"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-[#AFC2B2]">
                      <span className="inline-flex items-center gap-1">
                        <Palette className="w-3 h-3" />
                        Warna isi grup:
                      </span>
                      <input
                        type="color"
                        value={/^#[0-9a-fA-F]{6}$/.test(layer.primaryFill) ? layer.primaryFill : '#DBEAFE'}
                        onChange={(e) => handleRestyleLayer(layer.index, e.target.value)}
                        className="w-7 h-5 rounded border border-white/25 cursor-pointer bg-transparent"
                      />
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {inspectorTab === 'texts' && (
            <div className="space-y-2.5 max-h-[520px] overflow-y-auto pr-1">
              {texts.length === 0 ? (
                <p className="text-xs text-[#AFC2B2] py-4 text-center">
                  Tidak ada elemen &lt;text&gt; pada diagram ini.
                </p>
              ) : (
                texts.map((item) => (
                  <div key={item.index} className="space-y-1">
                    <label className="block text-[11px] font-mono text-[#89A08E]">
                      Label #{item.index + 1}
                    </label>
                    <input
                      type="text"
                      value={item.text}
                      onChange={(e) => handleUpdateText(item.index, e.target.value)}
                      className="glass-input w-full px-3 py-2 text-base sm:text-xs rounded-lg"
                    />
                  </div>
                ))
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
