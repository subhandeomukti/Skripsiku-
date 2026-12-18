import {
  AlignmentType,
  Document,
  Footer,
  FootnoteReferenceRun,
  HeadingLevel,
  ImageRun,
  Packer,
  PageBreak,
  PageNumber,
  Paragraph,
  TextRun,
} from 'docx';
import JSZip from 'jszip';
import { getDocHeading, getDocOrder, MAKALAH_DEFAULT_MARGINS } from '../data/campusTemplates';
import type { CampusTemplate, Thesis, ThesisChapter, ThesisReference } from '../types/thesis';
import { formatCitation } from './citationFormatter';
import { getTemplateDocx } from './templateDocxStore';

function cmToTwip(cm: number): number {
  return Math.round(cm * 566.929);
}

function base64ToUint8Array(base64: string): Uint8Array {
  const clean = base64.includes(',') ? base64.split(',')[1] : base64;
  const bin = atob(clean);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

async function measureImageDimensions(
  dataUrl: string,
  targetWidthPx: number
): Promise<{ width: number; height: number }> {
  const width = Math.min(200, Math.max(40, Math.round(targetWidthPx || 96)));
  if (typeof window === 'undefined' || typeof Image === 'undefined') {
    return { width, height: width };
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        const height = Math.max(24, Math.round(width * (img.naturalHeight / img.naturalWidth)));
        resolve({ width, height });
      } else {
        resolve({ width, height: width });
      }
    };
    img.onerror = () => resolve({ width, height: width });
    img.src = dataUrl;
  });
}

async function buildCoverLogoParagraph(thesis: Thesis): Promise<Paragraph | null> {
  const dataUrl = thesis.coverLogoDataUrl;
  if (!dataUrl || !dataUrl.startsWith('data:image/')) return null;
  try {
    const mimeMatch = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i);
    const rawExt = (mimeMatch?.[1] || 'png').toLowerCase();
    const imgType: 'png' | 'jpg' | 'gif' | 'bmp' =
      rawExt === 'jpeg' || rawExt === 'jpg' ? 'jpg' : rawExt === 'gif' ? 'gif' : 'png';
    const bytes = base64ToUint8Array(dataUrl);
    const { width, height } = await measureImageDimensions(dataUrl, thesis.coverLogoSizePx || 96);
    return new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 160, after: 220 },
      children: [
        new ImageRun({
          data: bytes,
          transformation: { width, height },
          type: imgType,
        }),
      ],
    });
  } catch {
    return null;
  }
}

function parseFootnoteEntries(footnotesText: string): Map<string, string> {
  const map = new Map<string, string>();
  if (!footnotesText.trim()) return map;
  let currentKey: string | null = null;
  for (const rawLine of footnotesText.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const match = line.match(/^\[(\d+)\]\s*(.+)$/);
    if (match) {
      currentKey = match[1];
      map.set(currentKey, match[2].trim());
    } else if (currentKey) {
      map.set(currentKey, `${map.get(currentKey) || ''} ${line}`.trim());
    }
  }
  return map;
}

function buildContentParagraphs(params: {
  text: string;
  font: string;
  sizeHalfPt: number;
  lineTwip: number;
  enableFootnotes: boolean;
  chapterFootnotes: Map<string, string>;
  allocateFootnoteId: (noteText: string) => number;
  consumedKeys: Set<string>;
}): Paragraph[] {
  const {
    text,
    font,
    sizeHalfPt,
    lineTwip,
    enableFootnotes,
    chapterFootnotes,
    allocateFootnoteId,
    consumedKeys,
  } = params;

  const lines = text.split(/\r?\n/);
  const paragraphs: Paragraph[] = [];

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      paragraphs.push(new Paragraph({ text: '' }));
      continue;
    }

    const isSubheading = /^\d+\.\d+(\.\d+)?\s+/.test(trimmed);
    const runs: Array<TextRun | FootnoteReferenceRun> = [];

    if (enableFootnotes) {
      const markerRegex = /\[\^(\d+)\]/g;
      let lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = markerRegex.exec(trimmed)) !== null) {
        if (match.index > lastIndex) {
          runs.push(
            new TextRun({
              text: trimmed.slice(lastIndex, match.index),
              font,
              size: sizeHalfPt,
              bold: isSubheading,
            })
          );
        }
        const key = match[1];
        consumedKeys.add(key);
        const noteText =
          chapterFootnotes.get(key) || `Catatan kaki [${key}] belum diisi pada editor.`;
        const footnoteId = allocateFootnoteId(noteText);
        runs.push(new FootnoteReferenceRun(footnoteId));
        lastIndex = match.index + match[0].length;
      }
      if (lastIndex < trimmed.length) {
        runs.push(
          new TextRun({
            text: trimmed.slice(lastIndex),
            font,
            size: sizeHalfPt,
            bold: isSubheading,
          })
        );
      }
    }

    if (runs.length === 0) {
      runs.push(
        new TextRun({
          text: trimmed,
          font,
          size: sizeHalfPt,
          bold: isSubheading,
        })
      );
    }

    paragraphs.push(
      new Paragraph({
        alignment: isSubheading ? AlignmentType.LEFT : AlignmentType.JUSTIFIED,
        spacing: {
          line: lineTwip,
          after: isSubheading ? 120 : 100,
          before: isSubheading ? 200 : 0,
        },
        indent: isSubheading ? undefined : { firstLine: 680 },
        children: runs,
      })
    );
  }

  return paragraphs;
}

/**
 * Inserts SkripsiKu generated Jurnal content directly into the user's uploaded .docx template
 * while preserving original font family, font sizes, margins, line spacing, columns, tables,
 * headings, headers, and footers intact.
 */
async function fillUploadedJournalDocxTemplate(params: {
  base64Template: string;
  thesis: Thesis;
  chapters: Record<string, ThesisChapter>;
  references: ThesisReference[];
  template: CampusTemplate;
}): Promise<Blob | null> {
  const { base64Template, thesis, chapters, references, template } = params;
  try {
    const zip = await JSZip.loadAsync(base64ToUint8Array(base64Template));
    const docEntry = zip.file('word/document.xml');
    if (!docEntry) return null;

    const xmlText = await docEntry.async('string');
    const parser = new DOMParser();
    const xmlDoc = parser.parseFromString(xmlText, 'application/xml');
    if (xmlDoc.getElementsByTagName('parsererror').length > 0) return null;

    const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
    const XML_NS = 'http://www.w3.org/XML/1998/namespace';
    const body = xmlDoc.getElementsByTagNameNS(W_NS, 'body')[0];
    if (!body) return null;

    const sortedRefs = [...references].sort((a, b) => a.authors.localeCompare(b.authors));
    const citationList = sortedRefs.map((ref, idx) =>
      formatCitation(ref, thesis.citationStyle || template.citationStyle, idx)
    );

    const sectionTexts = {
      title: thesis.title,
      author: `${thesis.authorName}${thesis.university ? ` — ${thesis.university}` : ''}`,
      abstrak: chapters.abstrak?.content?.trim() || '',
      keywords: thesis.abstractKeywords?.trim() || '',
      pendahuluan: chapters.bab1?.content?.trim() || '',
      metode: chapters.bab3?.content?.trim() || '',
      pembahasan: chapters.bab2?.content?.trim() || '',
      kesimpulan: chapters.bab5?.content?.trim() || '',
      pustaka: citationList.join('\n'),
    };

    const getParaText = (el: Element): string => {
      const tNodes = el.getElementsByTagNameNS(W_NS, 't');
      let out = '';
      for (let i = 0; i < tNodes.length; i++) {
        out += tNodes[i].textContent || '';
      }
      return out.trim();
    };

    const buildStyledParagraph = (
      styleSourceP: Element | null,
      text: string,
      forceBold = false
    ): Element => {
      const newP = xmlDoc.createElementNS(W_NS, 'w:p');
      let clonedRPr: Element | null = null;

      if (styleSourceP) {
        const srcPPr = styleSourceP.getElementsByTagNameNS(W_NS, 'pPr')[0];
        if (srcPPr) {
          newP.appendChild(srcPPr.cloneNode(true));
        }
        const srcRPr = styleSourceP.getElementsByTagNameNS(W_NS, 'rPr')[0];
        if (srcRPr) {
          clonedRPr = srcRPr.cloneNode(true) as Element;
        }
      }

      const run = xmlDoc.createElementNS(W_NS, 'w:r');
      if (clonedRPr) {
        if (forceBold && clonedRPr.getElementsByTagNameNS(W_NS, 'b').length === 0) {
          clonedRPr.appendChild(xmlDoc.createElementNS(W_NS, 'w:b'));
        }
        run.appendChild(clonedRPr);
      } else if (forceBold) {
        const rPr = xmlDoc.createElementNS(W_NS, 'w:rPr');
        rPr.appendChild(xmlDoc.createElementNS(W_NS, 'w:b'));
        run.appendChild(rPr);
      }

      const t = xmlDoc.createElementNS(W_NS, 'w:t');
      t.setAttributeNS(XML_NS, 'xml:space', 'preserve');
      t.textContent = text;
      run.appendChild(t);
      newP.appendChild(run);
      return newP;
    };

    // 1. Replace explicit placeholder tokens if present anywhere (e.g. {{JUDUL}}, {{ABSTRAK}}, etc.)
    const placeholderMap: Array<[RegExp, string]> = [
      [/\{\{\s*(JUDUL|TITLE)\s*\}\}/gi, sectionTexts.title],
      [/\{\{\s*(PENULIS|AUTHOR|NAMA)\s*\}\}/gi, sectionTexts.author],
      [/\{\{\s*(ABSTRAK|ABSTRACT)\s*\}\}/gi, sectionTexts.abstrak],
      [/\{\{\s*(KATA_KUNCI|KEYWORDS?)\s*\}\}/gi, sectionTexts.keywords],
      [/\{\{\s*(PENDAHULUAN|INTRODUCTION)\s*\}\}/gi, sectionTexts.pendahuluan],
      [/\{\{\s*(METODE|METODOLOGI|METHOD|METHODS)\s*\}\}/gi, sectionTexts.metode],
      [/\{\{\s*(HASIL|PEMBAHASAN|HASIL_PEMBAHASAN|DISCUSSION|RESULTS)\s*\}\}/gi, sectionTexts.pembahasan],
      [/\{\{\s*(KESIMPULAN|SIMPULAN|CONCLUSION)\s*\}\}/gi, sectionTexts.kesimpulan],
      [/\{\{\s*(DAFTAR_PUSTAKA|PUSTAKA|REFERENCES?)\s*\}\}/gi, sectionTexts.pustaka],
    ];

    let hadExplicitPlaceholders = false;
    const allParagraphsInDoc = Array.from(body.getElementsByTagNameNS(W_NS, 'p'));
    for (const p of allParagraphsInDoc) {
      const text = getParaText(p);
      if (!text.includes('{{')) continue;
      for (const [regex, replacement] of placeholderMap) {
        if (!regex.test(text) || !replacement) continue;
        hadExplicitPlaceholders = true;
        const lines = replacement.split(/\r?\n/).filter((l) => l.trim());
        const replacedFirst = text.replace(regex, lines[0] || '');
        const firstNew = buildStyledParagraph(p, replacedFirst);
        p.parentNode?.insertBefore(firstNew, p);
        for (let i = 1; i < lines.length; i++) {
          p.parentNode?.insertBefore(buildStyledParagraph(p, lines[i]), p);
        }
        p.parentNode?.removeChild(p);
        break;
      }
    }

    // 2. Match heading anchors in direct children of <w:body> (keeping <w:tbl> and <w:sectPr> intact!)
    if (!hadExplicitPlaceholders) {
      const directChildren = Array.from(body.children);
      type SectionSlot = 'abstrak' | 'pendahuluan' | 'metode' | 'pembahasan' | 'kesimpulan' | 'pustaka';

      const classifyHeading = (text: string): SectionSlot | 'keywords' | null => {
        const clean = text.replace(/^[IVXLCDM]+\.\s*|\d+(\.\d+)?\.?\s*/i, '').trim().toLowerCase();
        if (!clean || clean.length > 85) return null;
        if (/^(kata kunci|keywords?)\b/.test(clean)) return 'keywords';
        if (/^(abstrak|abstract|intisari)\b/.test(clean)) return 'abstrak';
        if (/^(pendahuluan|introduction|latar belakang)\b/.test(clean)) return 'pendahuluan';
        if (/^(metode|metodologi|methodology|methods|bahan dan metode)\b/.test(clean)) return 'metode';
        if (/^(hasil|pembahasan|hasil dan pembahasan|results|discussion|tinjauan pustaka|kajian teori)\b/.test(clean))
          return 'pembahasan';
        if (/^(kesimpulan|simpulan|penutup|conclusion|conclusions)\b/.test(clean)) return 'kesimpulan';
        if (/^(daftar pustaka|referensi|references|bibliography)\b/.test(clean)) return 'pustaka';
        return null;
      };

      const isSectionParagraph = (el: Element): boolean => el.localName === 'p';

      // Find default body paragraph style from the longest plain paragraph in body
      let defaultBodyP: Element | null = null;
      let maxBodyLen = 0;
      for (const child of directChildren) {
        if (!isSectionParagraph(child)) continue;
        const txt = getParaText(child);
        if (txt.length > maxBodyLen && !classifyHeading(txt)) {
          maxBodyLen = txt.length;
          defaultBodyP = child;
        }
      }

      // Replace title & author placeholder lines if present near the top before Abstrak/Pendahuluan
      let replacedTitle = false;
      let replacedAuthor = false;
      for (let i = 0; i < Math.min(directChildren.length, 14); i++) {
        const child = directChildren[i];
        if (!isSectionParagraph(child)) continue;
        const txt = getParaText(child);
        if (!txt) continue;
        if (classifyHeading(txt)) break;
        if (!replacedTitle && (/judul|title|artikel|template|maksimal/i.test(txt) || (i <= 2 && txt.length >= 10))) {
          const styledTitle = buildStyledParagraph(child, sectionTexts.title);
          body.insertBefore(styledTitle, child);
          body.removeChild(child);
          replacedTitle = true;
          continue;
        }
        if (replacedTitle && !replacedAuthor && (/penulis|author|nama|universitas|afiliasi/i.test(txt) || i <= 5)) {
          const styledAuthor = buildStyledParagraph(child, sectionTexts.author);
          body.insertBefore(styledAuthor, child);
          body.removeChild(child);
          replacedAuthor = true;
        }
      }

      // Re-scan direct children after top edits and fill each matched heading section
      const currentChildren = Array.from(body.children);
      const anchors: Array<{ idx: number; kind: SectionSlot | 'keywords' }> = [];
      currentChildren.forEach((child, idx) => {
        if (!isSectionParagraph(child)) return;
        const kind = classifyHeading(getParaText(child));
        if (kind) anchors.push({ idx, kind });
      });

      const slotContentMap: Record<SectionSlot, string[]> = {
        abstrak: sectionTexts.abstrak.split(/\r?\n/).map((s) => s.trim()).filter(Boolean),
        pendahuluan: sectionTexts.pendahuluan.split(/\r?\n/).map((s) => s.trim()).filter(Boolean),
        metode: sectionTexts.metode.split(/\r?\n/).map((s) => s.trim()).filter(Boolean),
        pembahasan: sectionTexts.pembahasan.split(/\r?\n/).map((s) => s.trim()).filter(Boolean),
        kesimpulan: sectionTexts.kesimpulan.split(/\r?\n/).map((s) => s.trim()).filter(Boolean),
        pustaka: citationList,
      };

      const filledSlots = new Set<SectionSlot>();

      // Process anchors in reverse order so body indices stay valid while inserting/removing
      for (let a = anchors.length - 1; a >= 0; a--) {
        const anchor = anchors[a];
        const headingEl = currentChildren[anchor.idx];

        if (anchor.kind === 'keywords') {
          if (sectionTexts.keywords) {
            const nextEl = currentChildren[anchor.idx + 1];
            const headingTxt = getParaText(headingEl);
            if (headingTxt.includes(':') || headingTxt.length > 18) {
              const updatedKw = buildStyledParagraph(
                headingEl,
                `Kata Kunci: ${sectionTexts.keywords}`
              );
              body.insertBefore(updatedKw, headingEl);
              body.removeChild(headingEl);
            } else if (nextEl && isSectionParagraph(nextEl) && !classifyHeading(getParaText(nextEl))) {
              const updatedKw = buildStyledParagraph(nextEl, sectionTexts.keywords);
              body.insertBefore(updatedKw, nextEl);
              body.removeChild(nextEl);
            }
          }
          continue;
        }

        const slot = anchor.kind;
        if (filledSlots.has(slot)) continue;
        const linesToInsert = slotContentMap[slot];
        if (!linesToInsert || linesToInsert.length === 0) continue;
        filledSlots.add(slot);

        const nextBoundaryIdx =
          a + 1 < anchors.length ? anchors[a + 1].idx : currentChildren.length;

        // Gather existing body paragraphs inside this section (preserve any <w:tbl> tables intact!)
        const removableParagraphs: Element[] = [];
        let sampleStyleP: Element | null = null;
        let firstTableInSection: Element | null = null;

        for (let k = anchor.idx + 1; k < nextBoundaryIdx; k++) {
          const el = currentChildren[k];
          if (el.localName === 'sectPr') break;
          if (el.localName === 'tbl') {
            if (!firstTableInSection) firstTableInSection = el;
            continue;
          }
          if (isSectionParagraph(el)) {
            if (!sampleStyleP && getParaText(el).length > 0) {
              sampleStyleP = el;
            }
            removableParagraphs.push(el);
          }
        }

        const styleToUse = sampleStyleP || defaultBodyP || headingEl;
        const insertBeforeNode = firstTableInSection || headingEl.nextSibling;

        for (const oldP of removableParagraphs) {
          body.removeChild(oldP);
        }

        for (const line of linesToInsert) {
          const isSubheading = /^\d+\.\d+(\.\d+)?\s+/.test(line);
          const pEl = buildStyledParagraph(styleToUse, line, isSubheading);
          if (insertBeforeNode && insertBeforeNode.parentNode === body) {
            body.insertBefore(pEl, insertBeforeNode);
          } else {
            const sectPr = body.getElementsByTagNameNS(W_NS, 'sectPr')[0] || null;
            body.insertBefore(pEl, sectPr);
          }
        }
      }
    }

    const serializer = new XMLSerializer();
    const updatedXml = serializer.serializeToString(xmlDoc);
    zip.file('word/document.xml', updatedXml);
    return await zip.generateAsync({ type: 'blob' });
  } catch (err) {
    console.warn('In-place template fill fallback triggered:', err);
    return null;
  }
}

export async function exportThesisToDocx(params: {
  thesis: Thesis;
  chapters: Record<string, ThesisChapter>;
  references: ThesisReference[];
  template: CampusTemplate;
}): Promise<void> {
  const { thesis, chapters, references, template } = params;
  const docType = thesis.docType || 'skripsi';
  const isMakalah = docType === 'makalah';
  const isJurnal = docType === 'jurnal';

  const safeName = (thesis.title || (isMakalah ? 'MakalahKu' : isJurnal ? 'JurnalKu' : 'SkripsiKu'))
    .replace(/[^a-zA-Z0-9\s_-]/g, '')
    .trim()
    .slice(0, 48)
    .replace(/\s+/g, '_');
  const downloadFilename = `${safeName || 'SkripsiKu'}_${template.shortName}.docx`;

  // Item #8-#10: When exporting a Jurnal using an uploaded .docx template, inject content directly into the uploaded template!
  if (isJurnal) {
    const cachedTemplateBase64 = await getTemplateDocx(template.id);
    if (cachedTemplateBase64) {
      const filledBlob = await fillUploadedJournalDocxTemplate({
        base64Template: cachedTemplateBase64,
        thesis,
        chapters,
        references,
        template,
      });
      if (filledBlob) {
        const url = URL.createObjectURL(filledBlob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = downloadFilename;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        URL.revokeObjectURL(url);
        return;
      }
    }
  }

  const enableFootnotes = thesis.referenceMode === 'catatan_kaki';
  const sectionOrder = getDocOrder(docType);

  const font = template.fontFamily || 'Times New Roman';
  const sizeHalfPt = (template.fontSizePt || 12) * 2;
  const lineTwip = Math.round(240 * (template.lineSpacing || 1.5));

  // Item #11-#12: Enforce A4 & 4-3-3-3 cm default margins for Makalah, or follow template for Jurnal/Skripsi
  const effectivePaperSize: 'A4' | 'Letter' =
    thesis.paperSize || (isMakalah ? 'A4' : template.paperSize);
  const effectiveMarginsCm = {
    top:
      thesis.marginTop ??
      (isMakalah && (!template.isCustom || template.id === 'makalah_standar')
        ? MAKALAH_DEFAULT_MARGINS.top
        : template.marginsCm.top),
    left:
      thesis.marginLeft ??
      (isMakalah && (!template.isCustom || template.id === 'makalah_standar')
        ? MAKALAH_DEFAULT_MARGINS.left
        : template.marginsCm.left),
    bottom:
      thesis.marginBottom ??
      (isMakalah && (!template.isCustom || template.id === 'makalah_standar')
        ? MAKALAH_DEFAULT_MARGINS.bottom
        : template.marginsCm.bottom),
    right:
      thesis.marginRight ??
      (isMakalah && (!template.isCustom || template.id === 'makalah_standar')
        ? MAKALAH_DEFAULT_MARGINS.right
        : template.marginsCm.right),
  };

  const docFootnotes: Record<number, { children: Paragraph[] }> = {};
  let nextFootnoteId = 1;
  const allocateFootnoteId = (noteText: string): number => {
    const id = nextFootnoteId;
    nextFootnoteId += 1;
    docFootnotes[id] = {
      children: [
        new Paragraph({
          spacing: { line: 240 },
          children: [
            new TextRun({
              text: noteText,
              font,
              size: Math.max(16, sizeHalfPt - 4),
            }),
          ],
        }),
      ],
    };
    return id;
  };

  const children: Paragraph[] = [];
  const logoPara = await buildCoverLogoParagraph(thesis);
  const logoPos = thesis.coverLogoPosition || 'above_title';

  // 1. Halaman Sampul / Cover
  if (logoPara && logoPos === 'above_title') {
    children.push(logoPara);
  }

  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 300 },
      children: [
        new TextRun({
          text: isMakalah ? 'MAKALAH' : isJurnal ? 'ARTIKEL JURNAL ILMIAH' : 'SKRIPSI',
          font,
          size: sizeHalfPt + 8,
          bold: true,
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 400, after: 300 },
      children: [
        new TextRun({
          text: thesis.title.toUpperCase(),
          font,
          size: sizeHalfPt + 6,
          bold: true,
        }),
      ],
    })
  );

  if (logoPara && logoPos === 'below_title') {
    children.push(logoPara);
  }

  if (thesis.subtitle) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 400 },
        children: [
          new TextRun({
            text: thesis.subtitle,
            font,
            size: sizeHalfPt,
            italics: true,
          }),
        ],
      })
    );
  }

  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 480, after: 120 },
      children: [
        new TextRun({
          text: isMakalah
            ? 'Diajukan untuk memenuhi tugas terstruktur mata kuliah akademik'
            : isJurnal
            ? 'Naskah Artikel Ilmiah Berbasis Kajian Literatur dan Data Terindeks'
            : 'Diajukan sebagai salah satu syarat untuk memperoleh gelar Sarjana',
          font,
          size: sizeHalfPt,
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 360, after: 100 },
      children: [
        new TextRun({
          text: 'Disusun oleh:',
          font,
          size: sizeHalfPt,
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 80 },
      children: [
        new TextRun({
          text: thesis.authorName,
          font,
          size: sizeHalfPt,
          bold: true,
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 360 },
      children: [
        new TextRun({
          text: `NIM: ${thesis.nim || '-'}`,
          font,
          size: sizeHalfPt,
        }),
      ],
    })
  );

  if (logoPara && logoPos === 'below_author') {
    children.push(logoPara);
  }

  if (thesis.advisor1 || thesis.advisor2) {
    const label1 = isMakalah || isJurnal ? 'Dosen Pengampu' : 'Pembimbing I';
    const label2 = isMakalah ? 'Mata Kuliah' : isJurnal ? 'Jurnal Tujuan' : 'Pembimbing II';
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 80 },
        children: [
          new TextRun({
            text: `${label1}: ${thesis.advisor1 || '-'}${
              thesis.advisor2 ? `   |   ${label2}: ${thesis.advisor2}` : ''
            }`,
            font,
            size: sizeHalfPt - 2,
          }),
        ],
      })
    );
  }

  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 600, after: 80 },
      children: [
        new TextRun({
          text: (thesis.department || 'PROGRAM STUDI').toUpperCase(),
          font,
          size: sizeHalfPt,
          bold: true,
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 80 },
      children: [
        new TextRun({
          text: (thesis.faculty || 'FAKULTAS').toUpperCase(),
          font,
          size: sizeHalfPt,
          bold: true,
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 80 },
      children: [
        new TextRun({
          text: (thesis.university || template.name).toUpperCase(),
          font,
          size: sizeHalfPt,
          bold: true,
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 200 },
      children: [
        new TextRun({
          text: thesis.year || String(new Date().getFullYear()),
          font,
          size: sizeHalfPt,
          bold: true,
        }),
      ],
    })
  );

  // 2. Chapters / Makalah / Jurnal Sections
  for (const key of sectionOrder) {
    const chapter = chapters[key];
    const headingText = getDocHeading(docType, key, template);
    const headingLines = headingText.split('\n');

    if (!isJurnal || key === 'abstrak' || key === 'bab1') {
      children.push(new Paragraph({ children: [new PageBreak()] }));
    }

    headingLines.forEach((line, idx) => {
      children.push(
        new Paragraph({
          heading: idx === 0 ? HeadingLevel.HEADING_1 : undefined,
          alignment: AlignmentType.CENTER,
          spacing: {
            before: idx === 0 ? 220 : 40,
            after: idx === headingLines.length - 1 ? 240 : 40,
          },
          children: [
            new TextRun({
              text: line,
              font,
              size: sizeHalfPt + 4,
              bold: true,
            }),
          ],
        })
      );
    });

    const chapterText = chapter?.content?.trim() || `[Bagian ${headingText.replace(/\n/g, ' ')} belum diisi]`;
    const isAbstract = key === 'abstrak';
    const isFrontMatter = key === 'kata_pengantar' || key === 'daftar_isi';
    const sectionLineTwip = isAbstract ? 240 : lineTwip;
    const chapterFootnotes = parseFootnoteEntries(chapter?.footnotesText || '');
    const consumedKeys = new Set<string>();

    if (key === 'daftar_isi') {
      for (const tocLine of chapterText.split(/\r?\n/)) {
        const t = tocLine.trimEnd();
        if (!t) continue;
        const isMainHeading = /^(HALAMAN|KATA|DAFTAR|BAB\s+[I|V|X]+)/i.test(t.trim());
        children.push(
          new Paragraph({
            alignment: AlignmentType.LEFT,
            spacing: { line: sectionLineTwip, after: 80 },
            indent: isMainHeading ? undefined : { left: 480 },
            children: [
              new TextRun({
                text: t.trim(),
                font,
                size: sizeHalfPt,
                bold: isMainHeading,
              }),
            ],
          })
        );
      }
    } else {
      children.push(
        ...buildContentParagraphs({
          text: chapterText,
          font,
          sizeHalfPt,
          lineTwip: sectionLineTwip,
          enableFootnotes: enableFootnotes && !isFrontMatter,
          chapterFootnotes,
          allocateFootnoteId,
          consumedKeys,
        })
      );
    }

    if (key === 'kata_pengantar') {
      children.push(
        new Paragraph({
          alignment: AlignmentType.RIGHT,
          spacing: { before: 360, after: 80 },
          children: [
            new TextRun({
              text: `${thesis.year || String(new Date().getFullYear())}`,
              font,
              size: sizeHalfPt,
            }),
          ],
        }),
        new Paragraph({
          alignment: AlignmentType.RIGHT,
          spacing: { before: 420 },
          children: [
            new TextRun({
              text: thesis.authorName || 'Penulis',
              font,
              size: sizeHalfPt,
              bold: true,
            }),
          ],
        })
      );
    }

    if (enableFootnotes && chapterFootnotes.size > consumedKeys.size) {
      const extraRuns: Array<TextRun | FootnoteReferenceRun> = [
        new TextRun({
          text: 'Catatan tambahan bagian ini: ',
          font,
          size: sizeHalfPt - 2,
          italics: true,
        }),
      ];
      for (const [k, noteText] of chapterFootnotes.entries()) {
        if (!consumedKeys.has(k)) {
          const fnId = allocateFootnoteId(noteText);
          extraRuns.push(new FootnoteReferenceRun(fnId));
          extraRuns.push(new TextRun({ text: ' ', font, size: sizeHalfPt - 2 }));
        }
      }
      children.push(
        new Paragraph({
          spacing: { before: 120, line: sectionLineTwip },
          children: extraRuns,
        })
      );
    }

    if (isAbstract && thesis.abstractKeywords) {
      children.push(
        new Paragraph({
          spacing: { before: 200, line: 240 },
          children: [
            new TextRun({
              text: 'Kata Kunci: ',
              font,
              size: sizeHalfPt,
              bold: true,
            }),
            new TextRun({
              text: thesis.abstractKeywords,
              font,
              size: sizeHalfPt,
              italics: true,
            }),
          ],
        })
      );
    }
  }

  // 3. Daftar Pustaka
  children.push(new Paragraph({ children: [new PageBreak()] }));
  children.push(
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      alignment: AlignmentType.CENTER,
      spacing: { before: 120, after: 280 },
      children: [
        new TextRun({
          text: 'DAFTAR PUSTAKA',
          font,
          size: sizeHalfPt + 4,
          bold: true,
        }),
      ],
    })
  );

  const sortedRefs = [...references].sort((a, b) => a.authors.localeCompare(b.authors));
  if (sortedRefs.length === 0) {
    children.push(
      new Paragraph({
        children: [
          new TextRun({
            text: 'Belum ada entri daftar pustaka yang tersimpan.',
            font,
            size: sizeHalfPt,
            italics: true,
          }),
        ],
      })
    );
  } else {
    sortedRefs.forEach((ref, idx) => {
      children.push(
        new Paragraph({
          alignment: AlignmentType.JUSTIFIED,
          spacing: { line: 240, after: 140 },
          indent: { left: 720, hanging: 720 },
          children: [
            new TextRun({
              text: formatCitation(ref, thesis.citationStyle || template.citationStyle, idx),
              font,
              size: sizeHalfPt,
            }),
          ],
        })
      );
    });
  }

  const doc = new Document({
    ...(Object.keys(docFootnotes).length > 0 ? { footnotes: docFootnotes } : {}),
    sections: [
      {
        properties: {
          page: {
            size: {
              width: effectivePaperSize === 'Letter' ? 12240 : 11906,
              height: effectivePaperSize === 'Letter' ? 15840 : 16838,
            },
            margin: {
              top: cmToTwip(effectiveMarginsCm.top),
              left: cmToTwip(effectiveMarginsCm.left),
              bottom: cmToTwip(effectiveMarginsCm.bottom),
              right: cmToTwip(effectiveMarginsCm.right),
            },
          },
          ...(isJurnal && template.columnCount === 2
            ? {
                column: {
                  count: 2,
                  space: 450,
                },
              }
            : {}),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({
                    children: [PageNumber.CURRENT],
                    font,
                    size: 20,
                  }),
                ],
              }),
            ],
          }),
        },
        children,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = downloadFilename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
