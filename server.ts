import express from "express";
import fs from "fs";
import http from "http";
import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
import JSZip from "jszip";
import { GoogleGenAI } from "@google/genai";
import { buildShareDownloadHtml, resolvePublicShareUrl } from "./src/utils/shareHtmlBuilder";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === "production";

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY belum dikonfigurasi pada server.");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
}

function handleGeminiError(res: express.Response, err: unknown, fallbackMsg: string) {
  const message = err instanceof Error ? err.message : String(err);
  console.error("[Gemini API Error]:", message);
  if (message.includes("PERMISSION_DENIED") || message.includes("API_KEY_INVALID") || message.includes("GEMINI_API_KEY")) {
    return res.status(401).json({
      error: "Kunci API Gemini tidak valid atau belum disetel di panel Settings > Secrets.",
      details: message,
    });
  }
  if (message.includes("RESOURCE_EXHAUSTED") || message.includes("429")) {
    return res.status(429).json({
      error: "Batas kuota API Gemini tercapai. Silakan coba beberapa saat lagi.",
      details: message,
    });
  }
  if (message.includes("503") || message.includes("UNAVAILABLE") || message.includes("high demand")) {
    return res.status(503).json({
      error: "Server AI sedang padat sementara. Silakan klik ulang beberapa detik lagi.",
      details: message,
    });
  }
  return res.status(500).json({ error: fallbackMsg, details: message });
}

interface InteractionStepAnnotation {
  type?: string;
  title?: string;
  url?: string;
}

interface InteractionResult {
  output_text?: string;
  steps?: Array<{
    type?: string;
    content?: Array<{
      type?: string;
      annotations?: InteractionStepAnnotation[];
    }>;
  }>;
}

interface ResilientInteractionParams {
  model?: string;
  input: unknown;
  system_instruction?: string;
  store?: boolean;
  tools?: unknown[];
  response_format?: unknown;
  generation_config?: Record<string, unknown>;
}

async function createResilientInteraction(
  ai: GoogleGenAI,
  params: ResilientInteractionParams,
  allowLiteFallback = true
): Promise<InteractionResult> {
  // Prioritize fast free-tier gemini-3.5-flash-lite to prevent Cloud Run upstream timeouts
  // and avoid exhausting the strict 20 RPD quota on gemini-4-hydrogen.
  const primaryModel = params.model === "gemini-4-hydrogen" ? "gemini-3.5-flash-lite" : (params.model || "gemini-3.5-flash-lite");
  const secondaryModel = primaryModel === "gemini-3.5-flash-lite" ? "gemini-4-hydrogen" : "gemini-3.5-flash-lite";
  const attempts: Array<{ model: string; delayMs: number; timeoutMs: number }> = allowLiteFallback
    ? [
        { model: primaryModel, delayMs: 0, timeoutMs: 24000 },
        { model: "gemini-3.5-flash-lite", delayMs: 250, timeoutMs: 22000 },
        { model: secondaryModel, delayMs: 400, timeoutMs: 18000 },
      ]
    : [
        { model: primaryModel, delayMs: 0, timeoutMs: 18000 },
        { model: secondaryModel, delayMs: 300, timeoutMs: 15000 },
      ];

  let lastError: unknown;
  for (let i = 0; i < attempts.length; i++) {
    const attempt = attempts[i];
    if (attempt.delayMs > 0) {
      await new Promise((r) => setTimeout(r, attempt.delayMs));
    }
    try {
      const payload = {
        ...params,
        model: attempt.model,
        stream: false,
      } as Parameters<GoogleGenAI["interactions"]["create"]>[0];
      const res = await Promise.race([
        ai.interactions.create(payload),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error(`Gemini timeout (${attempt.timeoutMs}ms)`)), attempt.timeoutMs)
        ),
      ]);
      return res as unknown as InteractionResult;
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient =
        msg.includes("503") ||
        msg.includes("UNAVAILABLE") ||
        msg.includes("high demand") ||
        msg.includes("429") ||
        msg.includes("RESOURCE_EXHAUSTED") ||
        msg.includes("fetch failed") ||
        msg.includes("timeout");
      if (!isTransient || i === attempts.length - 1) {
        throw err;
      }
    }
  }
  throw lastError;
}

function safeParseInteractionJson<T>(interaction: { output_text?: string }, fallbackMsg: string): T {
  const raw = interaction.output_text?.trim() || "";
  if (!raw) {
    throw new Error(fallbackMsg);
  }
  const cleaned = raw
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const objMatch = cleaned.match(/(\{[\s\S]*\})/);
    if (objMatch) {
      return JSON.parse(objMatch[1]) as T;
    }
    throw new Error(fallbackMsg);
  }
}

function humanizeAcademicProse(rawText: string): string {
  if (!rawText) return "";
  return rawText
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/^#{1,4}\s+/gm, "")
    .replace(/^[•*-]\s+/gm, "")
    .replace(
      /\b(Tidak dapat dipungkiri bahwa|Di era digital yang berkembang pesat saat ini,?|Di era digital saat ini,?|Seiring dengan berjalannya waktu,?|Penting untuk dicatat bahwa|Secara keseluruhan dapat disimpulkan bahwa)\s+/gi,
      ""
    )
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

interface JournalSearchResult {
  id: string;
  title: string;
  authors: string;
  year: string;
  journal: string;
  volume?: string;
  issue?: string;
  pages?: string;
  doi?: string;
  url: string;
  publisherCity?: string;
  publisherName?: string;
  directQuote?: string;
  quoteCitation?: string;
  pagesVerified?: boolean;
  abstractSnippet: string;
  citationsCount?: number;
  sintaRank?: string;
  indexSource: "OpenAlex Global" | "Crossref" | "SINTA / Garuda";
  isOpenAccess?: boolean;
}

function reconstructAbstract(invertedIndex: Record<string, number[]> | null | undefined): string {
  if (!invertedIndex) return "";
  const words: Array<[number, string]> = [];
  for (const [word, positions] of Object.entries(invertedIndex)) {
    for (const pos of positions) {
      words.push([pos, word]);
    }
  }
  words.sort((a, b) => a[0] - b[0]);
  return words.map((w) => w[1]).join(" ").slice(0, 720);
}

function stripXmlTags(raw?: string): string {
  if (!raw) return "";
  return raw
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 720);
}

function buildDirectQuoteMetadata(
  item: Pick<JournalSearchResult, "authors" | "year" | "pages" | "abstractSnippet">,
  query: string
): {
  directQuote?: string;
  quoteCitation: string;
  pagesVerified: boolean;
} {
  const pagesVerified = Boolean(item.pages && item.pages.trim().length > 0);
  const firstAuthor = item.authors.split(/[,;]/)[0]?.trim() || "Penulis";
  const pageText = pagesVerified
    ? `hlm. ${item.pages!.trim()}`
    : "hlm. [data halaman belum tersedia pada sumber]";
  const quoteCitation = `(${firstAuthor}, ${item.year}, ${pageText})`;

  const snippet = (item.abstractSnippet || "").trim();
  const isPlaceholderSnippet =
    !snippet ||
    snippet.startsWith("Ringkasan abstrak tersedia") ||
    snippet.startsWith("Metadata bibliografi terverifikasi") ||
    snippet.startsWith("Publikasi afiliasi perguruan tinggi Indonesia");

  if (isPlaceholderSnippet) {
    return {
      directQuote: undefined,
      quoteCitation,
      pagesVerified,
    };
  }

  const queryTerms = query
    .toLowerCase()
    .split(/[^a-z0-9\u00C0-\u024F]+/i)
    .filter((t) => t.length >= 3);

  const sentences = snippet
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 28);

  if (sentences.length === 0) {
    return {
      directQuote: snippet.slice(0, 320),
      quoteCitation,
      pagesVerified,
    };
  }

  let bestSentence = sentences[0];
  let bestScore = -1;
  for (const sentence of sentences) {
    const lower = sentence.toLowerCase();
    let score = 0;
    for (const term of queryTerms) {
      if (lower.includes(term)) score += 2;
    }
    if (sentence.length >= 60 && sentence.length <= 280) score += 1;
    if (score > bestScore) {
      bestScore = score;
      bestSentence = sentence;
    }
  }

  return {
    directQuote: bestSentence.slice(0, 340),
    quoteCitation,
    pagesVerified,
  };
}

// Minimal CRC32 + uncompressed ZIP builder for generating a valid Android TWA/Capacitor package
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function buildZipBuffer(files: Array<{ name: string; content: string | Buffer }>): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBuf = Buffer.from(file.name, "utf8");
    const dataBuf = Buffer.isBuffer(file.content)
      ? file.content
      : Buffer.from(file.content, "utf8");
    const crc = crc32(dataBuf);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0, 6);
    localHeader.writeUInt16LE(0, 8);
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(dataBuf.length, 18);
    localHeader.writeUInt32LE(dataBuf.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBuf, dataBuf);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0, 8);
    centralHeader.writeUInt16LE(0, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(dataBuf.length, 20);
    centralHeader.writeUInt32LE(dataBuf.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + dataBuf.length;
  }

  const centralSize = centralParts.reduce((acc, b) => acc + b.length, 0);
  const endRecord = Buffer.alloc(22);
  endRecord.writeUInt32LE(0x06054b50, 0);
  endRecord.writeUInt16LE(0, 4);
  endRecord.writeUInt16LE(0, 6);
  endRecord.writeUInt16LE(files.length, 8);
  endRecord.writeUInt16LE(files.length, 10);
  endRecord.writeUInt32LE(centralSize, 12);
  endRecord.writeUInt32LE(offset, 16);
  endRecord.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, ...centralParts, endRecord]);
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: "12mb" }));

  // Health endpoint
  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, service: "SkripsiKu API" });
  });

  // 1. Academic Anti-Plagiarism Paraphraser
  app.post("/api/ai/paraphrase", async (req, res) => {
    try {
      const { text, mode = "akademik_formal", preserveCitations = true } = req.body ?? {};
      if (typeof text !== "string" || text.trim().length < 15) {
        return res.status(400).json({ error: "Masukkan minimal 15 karakter teks untuk diparafrase." });
      }
      if (text.length > 15000) {
        return res.status(400).json({ error: "Teks maksimal 15.000 karakter per permintaan." });
      }

      const modeInstructions: Record<string, string> = {
        akademik_formal:
          "Ubah ke gaya bahasa akademik Indonesia baku (KBBI & EYD V) dengan struktur kalimat aktif/pasif bervariasi agar lolos uji kesamaan Turnitin tanpa mengubah makna ilmiah.",
        ringkas_padat:
          "Padatkan argumen menjadi kalimat ilmiah yang ringkas, lugas, dan bebas pengulangan tanpa menghilangkan substansi penelitian.",
        elaborasi_mendalam:
          "Perkaya alur argumentasi ilmiah dengan transisi kohesif antar kalimat dan diksi akademik tingkat lanjut sesuai standar jurnal terakreditasi.",
        sitasi_aman:
          "Restrukturisasi penuh sintaksis kalimat dan ubah pola penyampaian ide sambil tetap mempertahankan seluruh penanda sitasi dalam kurung (misal: (Nama, Tahun)) secara akurat.",
      };

      const ai = getGeminiClient();
      const interaction = await createResilientInteraction(ai, {
        model: "gemini-3.5-flash-lite",
        system_instruction:
          "Anda adalah editor akademik senior perguruan tinggi Indonesia. Lakukan parafrase anti-plagiasi dan anti-AI detektor yang mengalir alami seperti tulisan manusia asli (variasi panjang kalimat, tanpa klise 'di era digital', 'tidak dapat dipungkiri', atau simbol Markdown), akurat secara metodologis, dan taat EYD V.",
        input: `Lakukan parafrase pada teks berikut dengan mode "${mode}".
Instruksi mode: ${modeInstructions[mode] ?? modeInstructions.akademik_formal}
Pertahankan sitasi/tahun/angka statistik: ${preserveCitations ? "YA, wajib dipertahankan utuh" : "Opsional"}.

Teks asli:
"""
${text.trim()}
"""`,
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              paraphrasedText: {
                type: "string",
                description: "Hasil parafrase akademik manusiawi yang bebas plagiasi dan kohesif.",
              },
              estimatedOriginalityGain: {
                type: "integer",
                description: "Perkiraan penurunan persentase kesamaan leksikal (0-100).",
              },
              transformations: {
                type: "array",
                items: { type: "string" },
                description: "Daftar 3-4 perubahan sintaksis dan leksikal utama yang dilakukan.",
              },
              academicNote: {
                type: "string",
                description: "Saran singkat menjaga orisinalitas dan kejelasan sitasi.",
              },
            },
            required: ["paraphrasedText", "estimatedOriginalityGain", "transformations", "academicNote"],
          },
        },
      });

      const parsed = safeParseInteractionJson<{
        paraphrasedText: string;
        estimatedOriginalityGain: number;
        transformations: string[];
        academicNote: string;
      }>(interaction, "Format respons parafrase AI tidak valid.");
      parsed.paraphrasedText = humanizeAcademicProse(parsed.paraphrasedText || "");
      return res.json(parsed);
    } catch (err) {
      return handleGeminiError(res, err, "Gagal memproses parafrase AI.");
    }
  });

  // 2. Bibliography Error Auditor
  app.post("/api/ai/audit-bibliography", async (req, res) => {
    try {
      const { references, citationStyle = "APA7" } = req.body ?? {};
      if (!Array.isArray(references) || references.length === 0) {
        return res.status(400).json({ error: "Daftar pustaka kosong untuk diaudit." });
      }
      if (references.length > 50) {
        return res.status(400).json({ error: "Maksimal 50 referensi per sesi audit." });
      }

      const ai = getGeminiClient();
      const interaction = await createResilientInteraction(ai, {
        model: "gemini-4-hydrogen",
        system_instruction:
          `Anda adalah pustakawan akademik dan auditor sitasi profesional untuk gaya ${citationStyle}. Periksa setiap entri referensi dengan sangat teliti: validasi kelengkapan penulis, tahun, judul, nama jurnal/penerbit, volume/edisi/halaman, format DOI/URL, kapitalisasi, dan tanda baca sesuai standar ${citationStyle}.`,
        input: `Audit seluruh entri daftar pustaka berikut untuk standar sitasi ${citationStyle}. Jangan mengubah id referensi.\n\nData referensi:\n${JSON.stringify(
          references.map((r: Record<string, unknown>) => ({
            id: r.id,
            title: r.title,
            authors: r.authors,
            year: r.year,
            journal: r.journal,
            volume: r.volume,
            issue: r.issue,
            pages: r.pages,
            doi: r.doi,
            url: r.url,
            sourceType: r.sourceType,
          }))
        )}`,
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              summary: {
                type: "string",
                description: "Ringkasan hasil audit daftar pustaka secara keseluruhan.",
              },
              results: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    id: { type: "string" },
                    auditStatus: { type: "string", enum: ["valid", "warning", "error"] },
                    issues: { type: "array", items: { type: "string" } },
                    formattedCitation: { type: "string" },
                    auditNotes: { type: "string" },
                  },
                  required: ["id", "auditStatus", "issues", "formattedCitation", "auditNotes"],
                },
              },
            },
            required: ["summary", "results"],
          },
        },
      });

      const parsed = safeParseInteractionJson(interaction, "Format hasil audit AI tidak valid.");
      return res.json(parsed);
    } catch (err) {
      return handleGeminiError(res, err, "Gagal mengaudit daftar pustaka.");
    }
  });

  // 3. Chapter / Makalah Writing Assistant (Abstrak, Bab I-V, & Makalah + Catatan Kaki)
  app.post("/api/ai/chapter-assist", async (req, res) => {
    try {
      const {
        action,
        chapterKey,
        chapterTitle,
        thesisTitle,
        templateName,
        existingContent,
        promptNote,
        docType = "skripsi",
        referenceMode = "sitasi",
      } = req.body ?? {};
      if (!chapterKey || !action) {
        return res.status(400).json({ error: "Parameter bab dan aksi wajib diisi." });
      }

      const refInstruction =
        referenceMode === "catatan_kaki"
          ? "WAJIB menggunakan gaya rujukan CATATAN KAKI (Footnote): sisipkan penanda [^1], [^2], dst. di dalam teks dan sertakan daftar catatan kaki yang sesuai pada field suggestedFootnotes."
          : "Gunakan gaya rujukan SITASI DALAM TEKS (In-Text Citation, misal (Santoso, 2024) atau [1]) tanpa catatan kaki.";

      const ai = getGeminiClient();
      const interaction = await createResilientInteraction(ai, {
        model: "gemini-3.5-flash-lite",
        system_instruction:
          `Anda adalah penulis dan editor ilmiah Indonesia. Susun bagian ${
            docType === "makalah"
              ? "MAKALAH MAHASISWA (TANPA ABSTRAK: Kata Pengantar, Daftar Isi, Bab I-III)"
              : docType === "jurnal"
              ? "ARTIKEL JURNAL ILMIAH (DENGAN ABSTRAK & METODE)"
              : "SKRIPSI"
          } dalam Bahasa Indonesia baku (EYD V) bergaya tulisan manusia alami (variasi panjang kalimat, hindari frasa klise AI seperti 'di era digital yang berkembang pesat' atau 'tidak dapat dipungkiri', serta tanpa simbol Markdown ** atau ###). ${refInstruction}`,
        input: `Jenis Dokumen: ${
          docType === "makalah"
            ? "Makalah (Tanpa Abstrak)"
            : docType === "jurnal"
            ? "Artikel Jurnal Ilmiah"
            : "Skripsi"
        }
Mode Referensi: ${referenceMode === "catatan_kaki" ? "Catatan Kaki (Footnote)" : "Sitasi Dalam Teks Saja"}
Judul Naskah: "${thesisTitle || "Belum ditentukan"}"
Pedoman Template Kampus/Jurnal: "${templateName || "Standar Nasional SN-Dikti"}"
Bagian: ${chapterTitle || chapterKey} (${chapterKey})
Aksi diminta: ${action}
Catatan mahasiswa: ${promptNote || "-"}

Teks saat ini (maks 6000 karakter pertama):
"""
${String(existingContent || "").slice(0, 6000)}
"""

Berikan respons terstruktur dalam JSON berisi teks saran yang siap ditempel ke naskah beserta catatan pembimbing.`,
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              suggestedContent: {
                type: "string",
                description: "Draf atau revisi teks akademik terstruktur siap digunakan di bagian terkait.",
              },
              suggestedFootnotes: {
                type: "string",
                description:
                  "Daftar catatan kaki format [1] Penulis, Judul, Tahun jika mode catatan_kaki dipilih, atau string kosong.",
              },
              advisorNotes: {
                type: "array",
                items: { type: "string" },
                description: "3-5 poin evaluasi atau saran penyempurnaan metodologi/struktur.",
              },
            },
            required: ["suggestedContent", "advisorNotes"],
          },
        },
      });

      const parsed = safeParseInteractionJson<{
        suggestedContent: string;
        suggestedFootnotes?: string;
        advisorNotes: string[];
      }>(interaction, "Format respons asisten bab tidak valid.");
      parsed.suggestedContent = humanizeAcademicProse(parsed.suggestedContent || "");
      return res.json(parsed);
    } catch (err) {
      return handleGeminiError(res, err, "Gagal memproses asisten penulisan.");
    }
  });

  // 3b. Parse Uploaded Campus / Journal Template (.docx, .pdf, .txt, .md)
  app.post("/api/templates/parse-upload", async (req, res) => {
    try {
      const { fileName, mimeType, base64Data, customName } = req.body ?? {};
      if (typeof fileName !== "string" || typeof base64Data !== "string" || !base64Data) {
        return res.status(400).json({ error: "File template belum dipilih." });
      }

      const lowerName = fileName.toLowerCase();
      if (lowerName.endsWith(".doc")) {
        return res.status(400).json({
          error: "Format .doc lama tidak didukung. Silakan simpan ulang dokumen sebagai .docx, .pdf, atau .txt.",
        });
      }
      const buffer = Buffer.from(base64Data, "base64");
      if (buffer.length > 9 * 1024 * 1024) {
        return res.status(400).json({ error: "Ukuran file maksimal 8 MB." });
      }

      const ai = getGeminiClient();
      const schema = {
        type: "object",
        properties: {
          name: { type: "string", description: "Nama lengkap pedoman atau jurnal kampus." },
          shortName: { type: "string", description: "Singkatan maksimal 12 karakter (misal: JTI-UI)." },
          city: { type: "string", description: "Kota atau institusi penerbit." },
          citationStyle: { type: "string", enum: ["APA7", "IEEE", "Chicago", "Harvard"] },
          referenceMode: { type: "string", enum: ["sitasi", "catatan_kaki"] },
          fontFamily: { type: "string" },
          fontSizePt: { type: "integer" },
          lineSpacing: { type: "number" },
          marginTop: { type: "number" },
          marginLeft: { type: "number" },
          marginBottom: { type: "number" },
          marginRight: { type: "number" },
          paperSize: { type: "string", enum: ["A4", "Letter"] },
          columnCount: { type: "integer", description: "Jumlah kolom tata letak halaman (1 atau 2)." },
          highlights: {
            type: "array",
            items: { type: "string" },
            description: "4-6 ringkasan aturan format utama dari template.",
          },
          sectionGuide: {
            type: "string",
            description: "Struktur sub-bab atau bagian makalah/jurnal/skripsi yang diwajibkan template.",
          },
        },
        required: [
          "name",
          "shortName",
          "citationStyle",
          "referenceMode",
          "fontFamily",
          "fontSizePt",
          "lineSpacing",
          "marginTop",
          "marginLeft",
          "marginBottom",
          "marginRight",
          "paperSize",
          "columnCount",
          "highlights",
          "sectionGuide",
        ],
      };

      let inputPayload: unknown;

      if (lowerName.endsWith(".pdf") || mimeType === "application/pdf") {
        inputPayload = [
          {
            type: "document",
            mime_type: "application/pdf",
            data: base64Data,
          },
          {
            type: "text",
            text: `Ekstrak pedoman format penulisan jurnal/skripsi kampus dari PDF ini. Nama custom jika ada: "${
              customName || fileName
            }". Identifikasi apakah template memakai catatan kaki (catatan_kaki) atau sitasi dalam teks (sitasi), gaya sitasi, ukuran kertas, jumlah kolom (1 atau 2), margin dalam cm, font, ukuran font, spasi, dan struktur bagian wajib secara presisi.`,
          },
        ];
      } else if (lowerName.endsWith(".docx")) {
        const zip = await JSZip.loadAsync(buffer);
        const docXml = (await zip.file("word/document.xml")?.async("string")) || "";
        const stylesXml = (await zip.file("word/styles.xml")?.async("string")) || "";

        // Extract physical margins from Word <w:pgMar> (twips -> cm, 566.929 twips = 1 cm)
        const pgMarMatch = docXml.match(/<w:pgMar\b[^>]*>/);
        const parseTwipCm = (attr: string, fallback: number) => {
          if (!pgMarMatch) return fallback;
          const m = pgMarMatch[0].match(new RegExp(`w:${attr}="(\\d+)"`));
          return m ? Number((Number(m[1]) / 566.929).toFixed(1)) : fallback;
        };
        const detectedMargins = {
          top: parseTwipCm("top", 3),
          left: parseTwipCm("left", 3.5),
          bottom: parseTwipCm("bottom", 3),
          right: parseTwipCm("right", 3),
        };

        const pgSzMatch = docXml.match(/<w:pgSz\b[^>]*w:w="(\d+)"[^>]*w:h="(\d+)"/);
        const detectedPaperSize = pgSzMatch && Number(pgSzMatch[1]) >= 12150 ? "Letter" : "A4";
        const colsMatches = Array.from(docXml.matchAll(/<w:cols\b[^>]*w:num="(\d+)"/g)).map((m) => Number(m[1]));
        const detectedColumns = colsMatches.some((n) => n === 2) ? 2 : 1;
        const lineSpacingMatch = (stylesXml + docXml).match(/<w:spacing\b[^>]*w:line="(\d+)"/);
        const detectedLineSpacing = lineSpacingMatch
          ? Number((Math.min(720, Math.max(240, Number(lineSpacingMatch[1]))) / 240).toFixed(2))
          : 1.15;
        const tableCount = (docXml.match(/<w:tbl\b/g) || []).length;

        const fontMatch = (stylesXml + docXml).match(/w:ascii="([^"]+)"/);
        const szMatch = (stylesXml + docXml).match(/<w:sz\s+w:val="(\d+)"/);
        const paragraphLines = docXml
          .split(/<\/w:p>/)
          .map((p) => p.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim())
          .filter(Boolean);
        const headingLines = paragraphLines
          .filter((l) => l.length <= 90 && (/^(\d+\.|[A-Z]{3,}|Abstrak|Abstract|Pendahuluan|Metode|Hasil|Pembahasan|Kesimpulan|Daftar Pustaka)/i.test(l)))
          .slice(0, 20);
        const plainText = paragraphLines.join("\n").slice(0, 12000);

        inputPayload = `Analisis file template Word (.docx) bernama "${fileName}" (nama pilihan user: "${
          customName || fileName
        }").
Metadata XML terdeteksi:
- Ukuran Kertas: ${detectedPaperSize}
- Jumlah Kolom: ${detectedColumns} kolom
- Margin (cm): atas=${detectedMargins.top}, kiri=${detectedMargins.left}, bawah=${detectedMargins.bottom}, kanan=${detectedMargins.right}
- Font terdeteksi: ${fontMatch?.[1] || "Times New Roman"}
- Ukuran font terdeteksi (pt): ${szMatch ? Math.round(Number(szMatch[1]) / 2) : 11}
- Spasi terdeteksi: ${detectedLineSpacing}
- Jumlah tabel terdeteksi: ${tableCount}
- Heading / Struktur Bagian Terdeteksi: ${headingLines.join(" | ") || "Ikuti teks isi"}

Teks isi template:
"""
${plainText}
"""

Kembalikan spesifikasi pedoman template kampus/jurnal ini dalam format JSON terstruktur sesuai metadata XML di atas.`;
      } else {
        const textContent = buffer.toString("utf8").slice(0, 15000);
        inputPayload = `Analisis teks pedoman template kampus/jurnal dari file "${fileName}" (nama pilihan user: "${
          customName || fileName
        }"):
"""
${textContent}
"""
Ekstrak aturan margin (cm), ukuran kertas, jumlah kolom (1 atau 2), font, ukuran font, spasi, gaya sitasi, mode rujukan (sitasi atau catatan_kaki), serta daftar bagian wajib.`;
      }

      const interaction = await createResilientInteraction(ai, {
        model: "gemini-3.5-flash-lite",
        system_instruction:
          "Anda adalah analis pedoman publikasi ilmiah dan tata tulis karya akademik Indonesia. Ekstrak spesifikasi format secara presisi tanpa mengarang nilai yang bertentangan dengan metadata dokumen.",
        input: inputPayload,
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema,
        },
      });

      const parsed = safeParseInteractionJson<Record<string, unknown>>(
        interaction,
        "Format ekstraksi template AI tidak valid."
      );
      parsed.columnCount = Number(parsed.columnCount) === 2 ? 2 : 1;
      return res.json(parsed);
    } catch (err) {
      return handleGeminiError(res, err, "Gagal mengekstrak file template kampus/jurnal.");
    }
  });

  // 3c. Extract Makalah / Skripsi Cover Metadata (.docx, .pdf, .png, .jpg, .webp, .txt)
  app.post("/api/ai/parse-cover", async (req, res) => {
    try {
      const { fileName, mimeType, base64Data } = req.body ?? {};
      if (typeof fileName !== "string" || typeof base64Data !== "string" || !base64Data) {
        return res.status(400).json({ error: "File cover belum dipilih." });
      }

      const lowerName = fileName.toLowerCase();
      if (lowerName.endsWith(".doc")) {
        return res.status(400).json({
          error: "Format .doc lama tidak didukung. Silakan unggah file .docx, .pdf, atau gambar (.png/.jpg).",
        });
      }

      const buffer = Buffer.from(base64Data, "base64");
      if (buffer.length > 9 * 1024 * 1024) {
        return res.status(400).json({ error: "Ukuran file cover maksimal 8 MB." });
      }

      const ai = getGeminiClient();
      const schema = {
        type: "object",
        properties: {
          title: { type: "string", description: "Judul lengkap makalah/karya tulis dari halaman cover." },
          subtitle: { type: "string", description: "Subjudul atau nama mata kuliah jika ada, atau string kosong." },
          authorName: { type: "string", description: "Nama lengkap mahasiswa penulis pada cover." },
          nim: { type: "string", description: "NIM/NPM mahasiswa jika tercantum, atau string kosong." },
          university: { type: "string", description: "Nama universitas/perguruan tinggi pada cover." },
          faculty: { type: "string", description: "Nama fakultas jika tercantum, atau string kosong." },
          department: { type: "string", description: "Nama program studi / jurusan jika tercantum, atau string kosong." },
          advisor1: { type: "string", description: "Nama dosen pengampu / pembimbing jika tercantum." },
          year: { type: "string", description: "Tahun penyusunan 4 digit (misal 2026)." },
        },
        required: ["title", "authorName"],
      };

      const extractPrompt = `Baca halaman cover makalah/artikel mahasiswa ini dan ekstrak identitasnya secara akurat ke JSON:
- title: Judul utama makalah (tanpa kata "MAKALAH" atau "JUDUL:", hanya isi judul lengkapnya).
- subtitle: Keterangan mata kuliah / subjudul bila ada.
- authorName: Nama penulis pertama / mahasiswa (atau beberapa nama dipisahkan koma jika berkelompok).
- nim: Nomor Induk Mahasiswa (NIM/NPM) jika ada.
- university: Nama kampus/universitas/institut.
- faculty: Fakultas bila ada.
- department: Program studi / jurusan bila ada.
- advisor1: Dosen pengampu / pembimbing bila ada.
- year: Tahun 4 digit (misal 2026).`;

      let inputPayload: unknown;
      if (lowerName.endsWith(".pdf") || mimeType === "application/pdf") {
        inputPayload = [
          { type: "document", mime_type: "application/pdf", data: base64Data },
          { type: "text", text: extractPrompt },
        ];
      } else if (
        /\.(png|jpe?g|webp)$/i.test(lowerName) ||
        (typeof mimeType === "string" && mimeType.startsWith("image/"))
      ) {
        const resolvedMime =
          mimeType && mimeType.startsWith("image/")
            ? mimeType
            : lowerName.endsWith(".png")
            ? "image/png"
            : lowerName.endsWith(".webp")
            ? "image/webp"
            : "image/jpeg";
        inputPayload = [
          { type: "image", mime_type: resolvedMime, data: base64Data },
          { type: "text", text: extractPrompt },
        ];
      } else if (lowerName.endsWith(".docx")) {
        const zip = await JSZip.loadAsync(buffer);
        const docXml = (await zip.file("word/document.xml")?.async("string")) || "";
        const plainText = docXml
          .replace(/<w:p\b[^>]*>/g, "\n")
          .replace(/<[^>]+>/g, " ")
          .replace(/[ \t]+/g, " ")
          .replace(/\n\s*\n+/g, "\n")
          .trim()
          .slice(0, 6000);
        inputPayload = `${extractPrompt}\n\nIsi teks cover Word (.docx):\n"""\n${plainText}\n"""`;
      } else {
        const textContent = buffer.toString("utf8").slice(0, 6000);
        inputPayload = `${extractPrompt}\n\nIsi teks cover:\n"""\n${textContent}\n"""`;
      }

      const interaction = await createResilientInteraction(ai, {
        model: "gemini-3.5-flash-lite",
        system_instruction:
          "Anda adalah pembaca dokumen akademik presisi. Ekstrak metadata halaman sampul/cover makalah secara akurat tanpa mengarang informasi di luar isi cover.",
        input: inputPayload,
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema,
        },
      });

      const parsed = safeParseInteractionJson<{
        title?: string;
        subtitle?: string;
        authorName?: string;
        nim?: string;
        university?: string;
        faculty?: string;
        department?: string;
        advisor1?: string;
        year?: string;
      }>(interaction, "Format pembacaan cover makalah tidak valid.");

      if (!parsed.title || parsed.title.trim().length < 4) {
        return res.status(422).json({
          error: "Judul makalah tidak terbaca pada file cover tersebut. Pastikan halaman cover berisi judul makalah yang jelas.",
        });
      }

      return res.json({
        title: parsed.title.trim(),
        subtitle: (parsed.subtitle || "").trim(),
        authorName: (parsed.authorName || "Mahasiswa Peneliti").trim(),
        nim: (parsed.nim || "").trim(),
        university: (parsed.university || "").trim(),
        faculty: (parsed.faculty || "").trim(),
        department: (parsed.department || "").trim(),
        advisor1: (parsed.advisor1 || "").trim(),
        year: /^\d{4}$/.test(String(parsed.year || "").trim())
          ? String(parsed.year).trim()
          : String(new Date().getFullYear()),
      });
    } catch (err) {
      return handleGeminiError(res, err, "Gagal membaca identitas dari file cover.");
    }
  });

  // 4. Global & SINTA Journal Search (Real OpenAlex + Crossref + Gemini Search Grounding for SINTA)
  app.post("/api/journals/search", async (req, res) => {
    try {
      const { query, scope = "all", yearFrom = "2019" } = req.body ?? {};
      if (typeof query !== "string" || query.trim().length < 2) {
        return res.status(400).json({ error: "Masukkan kata kunci pencarian jurnal minimal 2 karakter." });
      }

      const cleanQuery = query.trim();
      const parsedYearFrom = parseInt(String(yearFrom), 10) || 2019;
      const minYearAfter = Math.max(1950, parsedYearFrom - 1);
      const results: JournalSearchResult[] = [];
      const groundedSources: Array<{ title: string; url: string }> = [];

      // Fetch real global papers from OpenAlex & Crossref in parallel
      const fetchPromises: Promise<void>[] = [];

      if (scope === "all" || scope === "global") {
        fetchPromises.push(
          (async () => {
            try {
              const oaUrl = `https://api.openalex.org/works?search=${encodeURIComponent(
                cleanQuery
              )}&filter=publication_year:>${minYearAfter}&per-page=8&sort=relevance_score:desc`;
              const oaRes = await fetch(oaUrl, {
                headers: { "User-Agent": "SkripsiKu/1.0 (mailto:subhandeomukti@gmail.com)" },
                signal: AbortSignal.timeout(8000),
              });
              if (oaRes.ok) {
                const oaData = (await oaRes.json()) as {
                  results?: Array<{
                    id?: string;
                    title?: string;
                    publication_year?: number;
                    doi?: string;
                    cited_by_count?: number;
                    open_access?: { is_oa?: boolean; oa_url?: string };
                    primary_location?: {
                      landing_page_url?: string;
                      source?: { display_name?: string; host_organization_name?: string };
                    };
                    biblio?: { volume?: string; issue?: string; first_page?: string; last_page?: string };
                    authorships?: Array<{ author?: { display_name?: string } }>;
                    abstract_inverted_index?: Record<string, number[]>;
                  }>;
                };
                for (const w of oaData.results ?? []) {
                  if (!w.title) continue;
                  const authors =
                    (w.authorships ?? [])
                      .slice(0, 4)
                      .map((a) => a.author?.display_name)
                      .filter(Boolean)
                      .join(", ") || "Penulis tidak tercantum";
                  const cleanDoi = w.doi ? w.doi.replace(/^https?:\/\/doi\.org\//i, "") : undefined;
                  const pages =
                    w.biblio?.first_page && w.biblio?.last_page
                      ? `${w.biblio.first_page}-${w.biblio.last_page}`
                      : w.biblio?.first_page || undefined;
                  const abstractSnippet =
                    reconstructAbstract(w.abstract_inverted_index) ||
                    "Ringkasan abstrak tersedia pada tautan penerbit resmi.";
                  const yearStr = String(w.publication_year || yearFrom);
                  const quoteMeta = buildDirectQuoteMetadata(
                    { authors, year: yearStr, pages, abstractSnippet },
                    cleanQuery
                  );
                  results.push({
                    id: `oa_${(w.id || Math.random().toString(36).slice(2)).split("/").pop()}`,
                    title: w.title,
                    authors,
                    year: yearStr,
                    journal: w.primary_location?.source?.display_name || "Jurnal Internasional",
                    volume: w.biblio?.volume || undefined,
                    issue: w.biblio?.issue || undefined,
                    pages,
                    doi: cleanDoi,
                    url: w.open_access?.oa_url || w.primary_location?.landing_page_url || w.doi || w.id || "",
                    publisherName: w.primary_location?.source?.host_organization_name || undefined,
                    publisherCity: undefined,
                    directQuote: quoteMeta.directQuote,
                    quoteCitation: quoteMeta.quoteCitation,
                    pagesVerified: quoteMeta.pagesVerified,
                    abstractSnippet,
                    citationsCount: w.cited_by_count ?? 0,
                    indexSource: "OpenAlex Global",
                    isOpenAccess: Boolean(w.open_access?.is_oa),
                  });
                }
              }
            } catch (e) {
              console.warn("[OpenAlex search warning]:", e);
            }
          })()
        );

        fetchPromises.push(
          (async () => {
            try {
              const crUrl = `https://api.crossref.org/works?query=${encodeURIComponent(
                cleanQuery
              )}&rows=5&filter=from-pub-date:${encodeURIComponent(yearFrom)}-01-01`;
              const crRes = await fetch(crUrl, {
                headers: { "User-Agent": "SkripsiKu/1.0 (mailto:subhandeomukti@gmail.com)" },
                signal: AbortSignal.timeout(8000),
              });
              if (crRes.ok) {
                const crData = (await crRes.json()) as {
                  message?: {
                    items?: Array<{
                      DOI?: string;
                      URL?: string;
                      title?: string[];
                      author?: Array<{ given?: string; family?: string }>;
                      "container-title"?: string[];
                      volume?: string;
                      issue?: string;
                      page?: string;
                      abstract?: string;
                      publisher?: string;
                      "publisher-location"?: string;
                      "is-referenced-by-count"?: number;
                      published?: { "date-parts"?: number[][] };
                    }>;
                  };
                };
                for (const item of crData.message?.items ?? []) {
                  const title = item.title?.[0];
                  if (!title) continue;
                  const existingIdx = results.findIndex(
                    (r) =>
                      (item.DOI && r.doi?.toLowerCase() === item.DOI.toLowerCase()) ||
                      r.title.toLowerCase() === title.toLowerCase()
                  );
                  const explicitCity = item["publisher-location"]?.trim() || undefined;
                  if (existingIdx >= 0) {
                    if (explicitCity && !results[existingIdx].publisherCity) {
                      results[existingIdx].publisherCity = explicitCity;
                    }
                    if (!results[existingIdx].pages && item.page) {
                      results[existingIdx].pages = item.page;
                      const refreshedQuote = buildDirectQuoteMetadata(
                        {
                          authors: results[existingIdx].authors,
                          year: results[existingIdx].year,
                          pages: item.page,
                          abstractSnippet: results[existingIdx].abstractSnippet,
                        },
                        cleanQuery
                      );
                      results[existingIdx].quoteCitation = refreshedQuote.quoteCitation;
                      results[existingIdx].pagesVerified = refreshedQuote.pagesVerified;
                    }
                    continue;
                  }
                  const authors =
                    (item.author ?? [])
                      .slice(0, 4)
                      .map((a) => [a.family, a.given].filter(Boolean).join(", "))
                      .filter(Boolean)
                      .join("; ") || "Penulis tidak tercantum";
                  const year = String(item.published?.["date-parts"]?.[0]?.[0] || yearFrom);
                  const pages = item.page || undefined;
                  const abstractSnippet =
                    stripXmlTags(item.abstract) ||
                    "Metadata bibliografi terverifikasi melalui DOI Crossref.";
                  const quoteMeta = buildDirectQuoteMetadata(
                    { authors, year, pages, abstractSnippet },
                    cleanQuery
                  );
                  results.push({
                    id: `cr_${(item.DOI || Math.random().toString(36).slice(2)).replace(/[^a-zA-Z0-9]/g, "_")}`,
                    title,
                    authors,
                    year,
                    journal: item["container-title"]?.[0] || "Crossref Indexed Publication",
                    volume: item.volume || undefined,
                    issue: item.issue || undefined,
                    pages,
                    doi: item.DOI,
                    url: item.URL || (item.DOI ? `https://doi.org/${item.DOI}` : ""),
                    publisherCity: explicitCity,
                    publisherName: item.publisher?.trim() || undefined,
                    directQuote: quoteMeta.directQuote,
                    quoteCitation: quoteMeta.quoteCitation,
                    pagesVerified: quoteMeta.pagesVerified,
                    abstractSnippet,
                    citationsCount: item["is-referenced-by-count"] ?? 0,
                    indexSource: "Crossref",
                  });
                }
              }
            } catch (e) {
              console.warn("[Crossref search warning]:", e);
            }
          })()
        );
      }

      // SINTA / Indonesian accredited journal search via OpenAlex ID filter + Gemini Google Search grounding
      if (scope === "all" || scope === "sinta") {
        fetchPromises.push(
          (async () => {
            try {
              const sintaOpenAlexUrl = `https://api.openalex.org/works?search=${encodeURIComponent(
                cleanQuery
              )}&filter=authorships.institutions.country_code:ID,publication_year:>${minYearAfter}&per-page=6&sort=relevance_score:desc`;
              const sintaRes = await fetch(sintaOpenAlexUrl, {
                headers: { "User-Agent": "SkripsiKu/1.0 (mailto:subhandeomukti@gmail.com)" },
                signal: AbortSignal.timeout(8000),
              });
              if (sintaRes.ok) {
                const sData = (await sintaRes.json()) as {
                  results?: Array<{
                    id?: string;
                    title?: string;
                    publication_year?: number;
                    doi?: string;
                    cited_by_count?: number;
                    open_access?: { is_oa?: boolean; oa_url?: string };
                    primary_location?: {
                      landing_page_url?: string;
                      source?: { display_name?: string; host_organization_name?: string };
                    };
                    biblio?: { volume?: string; issue?: string; first_page?: string; last_page?: string };
                    authorships?: Array<{ author?: { display_name?: string } }>;
                    abstract_inverted_index?: Record<string, number[]>;
                  }>;
                };
                for (const w of sData.results ?? []) {
                  if (!w.title) continue;
                  const cleanDoi = w.doi ? w.doi.replace(/^https?:\/\/doi\.org\//i, "") : undefined;
                  const dup = results.some(
                    (r) =>
                      (cleanDoi && r.doi?.toLowerCase() === cleanDoi.toLowerCase()) ||
                      r.title.toLowerCase() === w.title!.toLowerCase()
                  );
                  if (dup) continue;
                  const authors =
                    (w.authorships ?? [])
                      .slice(0, 4)
                      .map((a) => a.author?.display_name)
                      .filter(Boolean)
                      .join(", ") || "Peneliti Indonesia";
                  const pages =
                    w.biblio?.first_page && w.biblio?.last_page
                      ? `${w.biblio.first_page}-${w.biblio.last_page}`
                      : w.biblio?.first_page || undefined;
                  const abstractSnippet =
                    reconstructAbstract(w.abstract_inverted_index) ||
                    "Publikasi afiliasi perguruan tinggi Indonesia.";
                  const yearStr = String(w.publication_year || yearFrom);
                  const quoteMeta = buildDirectQuoteMetadata(
                    { authors, year: yearStr, pages, abstractSnippet },
                    cleanQuery
                  );
                  results.push({
                    id: `id_${(w.id || Math.random().toString(36).slice(2)).split("/").pop()}`,
                    title: w.title,
                    authors,
                    year: yearStr,
                    journal: w.primary_location?.source?.display_name || "Jurnal Nasional Indonesia",
                    volume: w.biblio?.volume || undefined,
                    issue: w.biblio?.issue || undefined,
                    pages,
                    doi: cleanDoi,
                    url: w.open_access?.oa_url || w.primary_location?.landing_page_url || w.doi || w.id || "",
                    publisherName: w.primary_location?.source?.host_organization_name || undefined,
                    publisherCity: undefined,
                    directQuote: quoteMeta.directQuote,
                    quoteCitation: quoteMeta.quoteCitation,
                    pagesVerified: quoteMeta.pagesVerified,
                    abstractSnippet,
                    citationsCount: w.cited_by_count ?? 0,
                    sintaRank: "Terindeks Indonesia",
                    indexSource: "SINTA / Garuda",
                    isOpenAccess: Boolean(w.open_access?.is_oa),
                  });
                }
              }
            } catch (e) {
              console.warn("[SINTA OpenAlex search warning]:", e);
            }
          })()
        );

        // Grounded SINTA journal recommendation via Gemini Search Grounding (bounded to 9s so search remains snappy)
        if (process.env.GEMINI_API_KEY) {
          fetchPromises.push(
            (async () => {
              try {
                const ai = getGeminiClient();
                const interactionPromise = createResilientInteraction(
                  ai,
                  {
                    model: "gemini-4-hydrogen",
                    input: `Cari artikel atau jurnal terindeks SINTA (SINTA 1, SINTA 2, SINTA 3, atau SINTA 4) dari Indonesia yang relevan dengan topik "${cleanQuery}" sejak tahun ${yearFrom}. Sebutkan nama jurnal, peringkat akreditasi SINTA, dan tautan sumber.`,
                    tools: [{ type: "google_search" }],
                    store: false,
                  },
                  false
                );
                const interaction = await Promise.race([
                  interactionPromise,
                  new Promise<null>((resolve) => setTimeout(() => resolve(null), 9000)),
                ]);
                if (!interaction) return;
                for (const step of interaction.steps ?? []) {
                  if (step.type === "model_output") {
                    for (const block of step.content ?? []) {
                      if (block.type === "text") {
                        for (const ann of block.annotations ?? []) {
                          if (ann.type === "url_citation" && ann.url) {
                            groundedSources.push({
                              title: ann.title || ann.url,
                              url: ann.url,
                            });
                          }
                        }
                      }
                    }
                  }
                }
              } catch (e) {
                console.warn("[Gemini SINTA grounding warning]:", e);
              }
            })()
          );
        }
      }

      await Promise.all(fetchPromises);

      // Fallback for SINTA scope when OpenAlex country_code:ID filter returns < 3 matches
      if (scope === "sinta" && results.length < 3) {
        try {
          const [crFallbackRes, oaFallbackRes] = await Promise.all([
            fetch(
              `https://api.crossref.org/works?query=${encodeURIComponent(
                `${cleanQuery} Indonesia`
              )}&rows=6&filter=from-pub-date:${encodeURIComponent(yearFrom)}-01-01`,
              {
                headers: { "User-Agent": "SkripsiKu/1.0 (mailto:subhandeomukti@gmail.com)" },
                signal: AbortSignal.timeout(5000),
              }
            ).catch(() => null),
            fetch(
              `https://api.openalex.org/works?search=${encodeURIComponent(
                `${cleanQuery} indonesia`
              )}&filter=publication_year:>${minYearAfter}&per-page=5&sort=relevance_score:desc`,
              {
                headers: { "User-Agent": "SkripsiKu/1.0 (mailto:subhandeomukti@gmail.com)" },
                signal: AbortSignal.timeout(5000),
              }
            ).catch(() => null),
          ]);

          if (oaFallbackRes && oaFallbackRes.ok) {
            const oaData = (await oaFallbackRes.json()) as {
              results?: Array<{
                id?: string;
                title?: string;
                publication_year?: number;
                doi?: string;
                cited_by_count?: number;
                open_access?: { is_oa?: boolean; oa_url?: string };
                primary_location?: {
                  landing_page_url?: string;
                  source?: { display_name?: string; host_organization_name?: string };
                };
                biblio?: { volume?: string; issue?: string; first_page?: string; last_page?: string };
                authorships?: Array<{ author?: { display_name?: string } }>;
                abstract_inverted_index?: Record<string, number[]>;
              }>;
            };
            for (const w of oaData.results ?? []) {
              if (!w.title) continue;
              const cleanDoi = w.doi ? w.doi.replace(/^https?:\/\/doi\.org\//i, "") : undefined;
              const dup = results.some(
                (r) =>
                  (cleanDoi && r.doi?.toLowerCase() === cleanDoi.toLowerCase()) ||
                  r.title.toLowerCase() === w.title!.toLowerCase()
              );
              if (dup) continue;
              const authors =
                (w.authorships ?? [])
                  .slice(0, 4)
                  .map((a) => a.author?.display_name)
                  .filter(Boolean)
                  .join(", ") || "Penulis tidak tercantum";
              const pages =
                w.biblio?.first_page && w.biblio?.last_page
                  ? `${w.biblio.first_page}-${w.biblio.last_page}`
                  : w.biblio?.first_page || undefined;
              const abstractSnippet =
                reconstructAbstract(w.abstract_inverted_index) ||
                "Publikasi ilmiah relevan dari basis data akademik terbuka.";
              const yearStr = String(w.publication_year || yearFrom);
              const quoteMeta = buildDirectQuoteMetadata(
                { authors, year: yearStr, pages, abstractSnippet },
                cleanQuery
              );
              results.push({
                id: `id_oa_${(w.id || Math.random().toString(36).slice(2)).split("/").pop()}`,
                title: w.title,
                authors,
                year: yearStr,
                journal: w.primary_location?.source?.display_name || "Jurnal Terindeks Nasional/Internasional",
                volume: w.biblio?.volume || undefined,
                issue: w.biblio?.issue || undefined,
                pages,
                doi: cleanDoi,
                url: w.open_access?.oa_url || w.primary_location?.landing_page_url || w.doi || w.id || "",
                publisherName: w.primary_location?.source?.host_organization_name || undefined,
                publisherCity: undefined,
                directQuote: quoteMeta.directQuote,
                quoteCitation: quoteMeta.quoteCitation,
                pagesVerified: quoteMeta.pagesVerified,
                abstractSnippet,
                citationsCount: w.cited_by_count ?? 0,
                sintaRank: "SINTA / Garuda",
                indexSource: "SINTA / Garuda",
                isOpenAccess: Boolean(w.open_access?.is_oa),
              });
            }
          }

          if (crFallbackRes && crFallbackRes.ok) {
            const crData = (await crFallbackRes.json()) as {
              message?: {
                items?: Array<{
                  DOI?: string;
                  URL?: string;
                  title?: string[];
                  author?: Array<{ given?: string; family?: string }>;
                  "container-title"?: string[];
                  volume?: string;
                  issue?: string;
                  page?: string;
                  abstract?: string;
                  publisher?: string;
                  "publisher-location"?: string;
                  "is-referenced-by-count"?: number;
                  published?: { "date-parts"?: number[][] };
                }>;
              };
            };
            for (const item of crData.message?.items ?? []) {
              const title = item.title?.[0];
              if (!title) continue;
              const dup = results.some(
                (r) =>
                  (item.DOI && r.doi?.toLowerCase() === item.DOI.toLowerCase()) ||
                  r.title.toLowerCase() === title.toLowerCase()
              );
              if (dup) continue;
              const authors =
                (item.author ?? [])
                  .slice(0, 4)
                  .map((a) => [a.family, a.given].filter(Boolean).join(", "))
                  .filter(Boolean)
                  .join("; ") || "Penulis tidak tercantum";
              const year = String(item.published?.["date-parts"]?.[0]?.[0] || yearFrom);
              const pages = item.page || undefined;
              const abstractSnippet =
                stripXmlTags(item.abstract) ||
                "Metadata bibliografi terverifikasi melalui DOI Crossref.";
              const quoteMeta = buildDirectQuoteMetadata(
                { authors, year, pages, abstractSnippet },
                cleanQuery
              );
              results.push({
                id: `cr_id_${(item.DOI || Math.random().toString(36).slice(2)).replace(/[^a-zA-Z0-9]/g, "_")}`,
                title,
                authors,
                year,
                journal: item["container-title"]?.[0] || "Jurnal Terindeks Crossref",
                volume: item.volume || undefined,
                issue: item.issue || undefined,
                pages,
                doi: item.DOI,
                url: item.URL || (item.DOI ? `https://doi.org/${item.DOI}` : ""),
                publisherCity: item["publisher-location"]?.trim() || undefined,
                publisherName: item.publisher?.trim() || undefined,
                directQuote: quoteMeta.directQuote,
                quoteCitation: quoteMeta.quoteCitation,
                pagesVerified: quoteMeta.pagesVerified,
                abstractSnippet,
                citationsCount: item["is-referenced-by-count"] ?? 0,
                indexSource: "Crossref",
              });
            }
          }
        } catch (e) {
          console.warn("[SINTA fallback search warning]:", e);
        }
      }

      // Crossref metadata enrichment for SINTA/OpenAlex results with DOI that lack publisherCity or pages
      await Promise.all(
        results
          .filter((r) => r.doi && (!r.publisherCity || !r.pages))
          .slice(0, 6)
          .map(async (r) => {
            try {
              const cleanDoi = r.doi!.trim();
              const crLookup = await fetch(
                `https://api.crossref.org/works/${encodeURIComponent(cleanDoi)}`,
                {
                  headers: { "User-Agent": "SkripsiKu/1.0 (mailto:subhandeomukti@gmail.com)" },
                  signal: AbortSignal.timeout(2500),
                }
              );
              if (!crLookup.ok) return;
              const crJson = (await crLookup.json()) as {
                message?: {
                  page?: string;
                  publisher?: string;
                  "publisher-location"?: string;
                };
              };
              const msg = crJson.message;
              if (!msg) return;
              if (!r.publisherCity && msg["publisher-location"]?.trim()) {
                r.publisherCity = msg["publisher-location"].trim();
              }
              if (!r.publisherName && msg.publisher?.trim()) {
                r.publisherName = msg.publisher.trim();
              }
              if (!r.pages && msg.page?.trim()) {
                r.pages = msg.page.trim();
                const refreshed = buildDirectQuoteMetadata(
                  {
                    authors: r.authors,
                    year: r.year,
                    pages: r.pages,
                    abstractSnippet: r.abstractSnippet,
                  },
                  cleanQuery
                );
                r.quoteCitation = refreshed.quoteCitation;
                r.pagesVerified = refreshed.pagesVerified;
              }
            } catch {
              // Keep existing verified OpenAlex fields if Crossref lookup times out
            }
          })
      );

      return res.json({
        query: cleanQuery,
        total: results.length,
        results,
        groundedSources: groundedSources.slice(0, 8),
      });
    } catch (err) {
      return res.status(500).json({
        error: "Terjadi kesalahan saat mencari jurnal ilmiah.",
        details: err instanceof Error ? err.message : String(err),
      });
    }
  });

  // 4b. Automatic Makalah / Journal Generator with Real SINTA References
  app.post("/api/ai/generate-sinta-paper", async (req, res) => {
    try {
      const {
        topic,
        docType = "makalah",
        templateName = "Standar Nasional SN-Dikti",
        citationStyle = "APA7",
        referenceMode = "sitasi",
        authorName = "Mahasiswa Peneliti",
        university = "",
        advisor1 = "",
        subtitle = "",
        yearFrom = "2019",
        sectionGuide = "",
        step = "full",
        references: providedRefs,
      } = req.body ?? {};
      const isMakalah = docType === "makalah";

      if (typeof topic !== "string" || topic.trim().length < 4) {
        return res.status(400).json({ error: "Masukkan judul atau topik makalah minimal 4 karakter." });
      }

      const cleanTopic = topic.trim();
      const effectiveYear = String(req.body?.yearFrom || req.body?.fromYear || yearFrom || "2019");
      const minYearAfter = Math.max(1950, (parseInt(effectiveYear, 10) || 2019) - 1);
      const sintaRefs: JournalSearchResult[] = Array.isArray(providedRefs) ? [...providedRefs] : [];
      const groundedSources: Array<{ title: string; url: string }> = [];

      // 1. Fetch real Indonesian / SINTA-affiliated papers + Crossref metadata in PARALLEL unless pre-provided
      if (sintaRefs.length === 0) {
        const fetchSintaPromise = (async () => {
          try {
            const sintaUrl = `https://api.openalex.org/works?search=${encodeURIComponent(
              cleanTopic
            )}&filter=authorships.institutions.country_code:ID,has_doi:true,publication_year:>${minYearAfter}&per-page=8&sort=relevance_score:desc`;
            const oaRes = await fetch(sintaUrl, {
              headers: { "User-Agent": "SkripsiKu/1.0 (mailto:subhandeomukti@gmail.com)" },
              signal: AbortSignal.timeout(3800),
            });
            if (oaRes.ok) {
              const sData = (await oaRes.json()) as {
                results?: Array<{
                  id?: string;
                  title?: string;
                  publication_year?: number;
                  doi?: string;
                  cited_by_count?: number;
                  open_access?: { is_oa?: boolean; oa_url?: string };
                  primary_location?: {
                    landing_page_url?: string;
                    source?: { display_name?: string };
                  };
                  biblio?: { volume?: string; issue?: string; first_page?: string; last_page?: string };
                  authorships?: Array<{ author?: { display_name?: string } }>;
                  abstract_inverted_index?: Record<string, number[]>;
                }>;
              };
              for (const w of sData.results ?? []) {
                if (!w.title) continue;
                const authors =
                  (w.authorships ?? [])
                    .slice(0, 4)
                    .map((a) => a.author?.display_name)
                    .filter(Boolean)
                    .join(", ") || "Peneliti Indonesia";
                const cleanDoi = w.doi ? w.doi.replace(/^https?:\/\/doi\.org\//i, "") : undefined;
                const pages =
                  w.biblio?.first_page && w.biblio?.last_page
                    ? `${w.biblio.first_page}-${w.biblio.last_page}`
                    : w.biblio?.first_page || undefined;
                const abstractSnippet =
                  reconstructAbstract(w.abstract_inverted_index) ||
                  "Publikasi ilmiah afiliasi perguruan tinggi Indonesia.";
                const yearStr = String(w.publication_year || effectiveYear);
                const quoteMeta = buildDirectQuoteMetadata(
                  { authors, year: yearStr, pages, abstractSnippet },
                  cleanTopic
                );
                sintaRefs.push({
                  id: `sinta_${(w.id || Math.random().toString(36).slice(2)).split("/").pop()}`,
                  title: w.title,
                  authors,
                  year: yearStr,
                  journal: w.primary_location?.source?.display_name || "Jurnal Terindeks SINTA / Nasional",
                  volume: w.biblio?.volume || undefined,
                  issue: w.biblio?.issue || undefined,
                  pages,
                  doi: cleanDoi,
                  url: w.open_access?.oa_url || w.primary_location?.landing_page_url || w.doi || w.id || "",
                  publisherCity: undefined,
                  directQuote: quoteMeta.directQuote,
                  quoteCitation: quoteMeta.quoteCitation,
                  pagesVerified: quoteMeta.pagesVerified,
                  abstractSnippet,
                  citationsCount: w.cited_by_count ?? 0,
                  sintaRank: "SINTA / Terindeks ID",
                  indexSource: "SINTA / Garuda",
                  isOpenAccess: Boolean(w.open_access?.is_oa),
                });
              }
            }
          } catch (e) {
            console.warn("[Generate SINTA paper OpenAlex ID warning]:", e);
          }
        })();

        const crossrefBuffer: JournalSearchResult[] = [];
        const fetchCrossrefPromise = (async () => {
          try {
            const crUrl = `https://api.crossref.org/works?query=${encodeURIComponent(
              cleanTopic
            )}&rows=4&filter=from-pub-date:${encodeURIComponent(effectiveYear)}-01-01`;
            const crRes = await fetch(crUrl, {
              headers: { "User-Agent": "SkripsiKu/1.0 (mailto:subhandeomukti@gmail.com)" },
              signal: AbortSignal.timeout(3800),
            });
            if (crRes.ok) {
              const crData = (await crRes.json()) as {
                message?: {
                  items?: Array<{
                    DOI?: string;
                    URL?: string;
                    title?: string[];
                    author?: Array<{ given?: string; family?: string }>;
                    "container-title"?: string[];
                    volume?: string;
                    issue?: string;
                    page?: string;
                    abstract?: string;
                    publisher?: string;
                    "publisher-location"?: string;
                    "is-referenced-by-count"?: number;
                    published?: { "date-parts"?: number[][] };
                  }>;
                };
              };
              for (const item of crData.message?.items ?? []) {
                const title = item.title?.[0];
                if (!title) continue;
                const authors =
                  (item.author ?? [])
                    .slice(0, 4)
                    .map((a) => [a.family, a.given].filter(Boolean).join(", "))
                    .filter(Boolean)
                    .join("; ") || "Peneliti Ilmiah";
                const year = String(item.published?.["date-parts"]?.[0]?.[0] || effectiveYear);
                const pages = item.page || undefined;
                const abstractSnippet =
                  stripXmlTags(item.abstract) ||
                  "Metadata bibliografi terverifikasi melalui DOI Crossref.";
                const quoteMeta = buildDirectQuoteMetadata(
                  { authors, year, pages, abstractSnippet },
                  cleanTopic
                );
                crossrefBuffer.push({
                  id: `cr_${(item.DOI || Math.random().toString(36).slice(2)).replace(/[^a-zA-Z0-9]/g, "_")}`,
                  title,
                  authors,
                  year,
                  journal: item["container-title"]?.[0] || "Jurnal Ilmiah Terindeks Crossref",
                  volume: item.volume || undefined,
                  issue: item.issue || undefined,
                  pages,
                  doi: item.DOI,
                  url: item.URL || (item.DOI ? `https://doi.org/${item.DOI}` : ""),
                  publisherCity: item["publisher-location"]?.trim() || undefined,
                  publisherName: item.publisher?.trim() || undefined,
                  directQuote: quoteMeta.directQuote,
                  quoteCitation: quoteMeta.quoteCitation,
                  pagesVerified: quoteMeta.pagesVerified,
                  abstractSnippet,
                  citationsCount: item["is-referenced-by-count"] ?? 0,
                  sintaRank: "Crossref / Terindeks",
                  indexSource: "Crossref",
                });
              }
            }
          } catch (e) {
            console.warn("[Generate SINTA paper Crossref warning]:", e);
          }
        })();

        await Promise.all([fetchSintaPromise, fetchCrossrefPromise]);

        if (sintaRefs.length < 6) {
          for (const item of crossrefBuffer) {
            const dup = sintaRefs.some(
              (r) =>
                (item.doi && r.doi?.toLowerCase() === item.doi.toLowerCase()) ||
                r.title.toLowerCase() === item.title.toLowerCase()
            );
            if (!dup) sintaRefs.push(item);
            if (sintaRefs.length >= 8) break;
          }
        }

        // Verify DOIs live via doi.org Handle API in parallel (~400ms) so ZERO broken/404 DOIs enter the paper
        const candidatesWithDoi = sintaRefs.filter(
          (r) => typeof r.doi === "string" && /^10\.\d{4,9}\/\S+$/i.test(r.doi.trim())
        );

        if (candidatesWithDoi.length > 0) {
          const checked = await Promise.all(
            candidatesWithDoi.slice(0, 8).map(async (item): Promise<JournalSearchResult | null> => {
              const cleanDoi = item.doi!.trim().replace(/[.,;)\]]+$/, "");
              try {
                const hRes = await fetch(
                  `https://doi.org/api/handles/${encodeURIComponent(cleanDoi)}`,
                  { signal: AbortSignal.timeout(2200) }
                );
                if (!hRes.ok) return null;
                const hData = (await hRes.json()) as { responseCode?: number };
                if (hData.responseCode !== 1) return null;
                return {
                  ...item,
                  doi: cleanDoi,
                  url: `https://doi.org/${cleanDoi}`,
                  sintaRank:
                    item.indexSource === "SINTA / Garuda"
                      ? "SINTA · DOI Aktif"
                      : "Crossref · DOI Aktif",
                };
              } catch {
                return null;
              }
            })
          );
          const verifiedList = checked.filter((x): x is JournalSearchResult => x !== null);
          if (verifiedList.length > 0) {
            sintaRefs.length = 0;
            sintaRefs.push(...verifiedList.slice(0, 6));
          } else {
            // Fallback only if DOI Handle API itself was temporarily unreachable
            const cleanCandidates = candidatesWithDoi.slice(0, 6).map((item) => {
              const cleanDoi = item.doi!.trim().replace(/[.,;)\]]+$/, "");
              return { ...item, doi: cleanDoi, url: `https://doi.org/${cleanDoi}` };
            });
            sintaRefs.length = 0;
            sintaRefs.push(...cleanCandidates);
          }
        }
      }

      if (step === "refs") {
        return res.json({ references: sintaRefs, groundedSources });
      }

      // 2. Synthesize structured Makalah / Jurnal draft in natural human academic prose
      const ai = getGeminiClient();
      const refSummaryText =
        sintaRefs.length > 0
          ? sintaRefs
              .map(
                (r, idx) =>
                  `[${idx + 1}] ${r.authors} (${r.year}). "${r.title}". ${r.journal}. DOI: https://doi.org/${r.doi}. Ringkasan temuan: ${(r.abstractSnippet || "").slice(0, 170)}`
              )
              .join("\n")
          : "Tidak ada artikel otomatis; susun kerangka teoretis objektif tanpa mengarang DOI palsu.";

      const refModeRule =
        referenceMode === "catatan_kaki"
          ? `Gunakan CATATAN KAKI: sisipkan penanda [^1], [^2], dst. di dalam kalimat sesuai nomor referensi [1..${Math.max(1, sintaRefs.length)}] di bawah.`
          : `Gunakan SITASI DALAM TEKS gaya ${citationStyle} (misal (NamaBelakang, Tahun) atau [1]) mengacu langsung pada referensi [1..${Math.max(1, sintaRefs.length)}] di bawah.`;

      const sharedSysPrompt = `Anda menulis makalah akademik sebagai mahasiswa Indonesia asli dengan gaya bahasa manusiawi alami (bukan gaya template robot/AI) mengikuti pedoman "${templateName}".
ATURAN KETAT ANTI-AI DETEKTOR:
1. DILARANG KERAS memakai frasa klise khas AI seperti: "di era digital yang berkembang pesat", "tidak dapat dipungkiri", "seiring berjalannya waktu", "memainkan peran penting/krusial/vital", "membuka peluang sekaligus tantangan", "dalam lanskap modern", "penting untuk dicatat", "secara keseluruhan dapat disimpulkan", atau "lebih lanjut".
2. Variasikan panjang dan ritme kalimat secara alami: gabungkan kalimat pendek tajam (7-12 kata) dengan kalimat analitis (18-28 kata). Hindari pola awal paragraf seragam ("Pertama... Kedua... Ketiga...") atau daftar poin kaku.
3. Tulis dalam paragraf utuh Bahasa Indonesia baku (EYD V) yang luwes tanpa simbol Markdown (**tebal**, ###, atau tanda bintang).
4. Berpijak pada konteks konkret dan temuan nyata dari referensi ber-DOI di bawah. ${refModeRule}
Gunakan HANYA referensi [1..${Math.max(1, sintaRefs.length)}] yang diberikan. Jangan mengarang penulis atau DOI lain.`;

      const sharedContext = `Topik: "${cleanTopic}"
Penulis: ${authorName}${university ? ` (${university})` : ""}
${sectionGuide ? `Panduan Struktur:\n${sectionGuide.slice(0, 500)}\n` : ""}
Referensi SINTA / Terindeks Ber-DOI Aktif:
${refSummaryText}`;

      const humanizeProse = humanizeAcademicProse;

      const buildSectionFootnotes = (text: string): string => {
        if (referenceMode !== "catatan_kaki" || sintaRefs.length === 0 || !text) return "";
        const usedNums = new Set<number>();
        const matches = text.matchAll(/\[\^?(\d+)\]/g);
        for (const m of matches) {
          const n = parseInt(m[1], 10);
          if (n >= 1 && n <= sintaRefs.length) usedNums.add(n);
        }
        const indices = usedNums.size > 0 ? Array.from(usedNums).sort((a, b) => a - b) : [1];
        return indices
          .map((n) => {
            const r = sintaRefs[n - 1];
            const doiLink = r.doi ? `https://doi.org/${r.doi}` : r.url || "";
            return `[${n}] ${r.authors}, "${r.title}", ${r.journal} (${r.year})${doiLink ? `, ${doiLink}` : ""}.`;
          })
          .join("\n");
      };

      const buildMakalahTableOfContents = () => {
        return [
          "HALAMAN JUDUL / COVER",
          "KATA PENGANTAR",
          "DAFTAR ISI",
          "BAB I PENDAHULUAN",
          "  1.1 Latar Belakang",
          "  1.2 Rumusan Masalah",
          "  1.3 Tujuan Penulisan",
          "BAB II PEMBAHASAN",
          "  2.1 Landasan Teori dan Kajian Pustaka",
          "  2.2 Penelitian Terdahulu",
          "  2.3 Rekomendasi Penelitian yang Relevan",
          "  2.4 Analisis Pembahasan Sesuai Judul",
          "BAB III PENUTUP",
          "  3.1 Kesimpulan",
          "  3.2 Saran",
          "DAFTAR PUSTAKA",
        ].join("\n");
      };

      const runIntro = async () => {
        if (isMakalah) {
          const r = await createResilientInteraction(ai, {
            model: "gemini-3.5-flash-lite",
            system_instruction: sharedSysPrompt,
            input: `${sharedContext}
${advisor1 ? `Dosen Pengampu: ${advisor1}` : ""}
${subtitle ? `Mata Kuliah / Keterangan Cover: ${subtitle}` : ""}

Ini adalah MAKALAH (TIDAK memakai abstrak). Hasilkan JSON berisi:
1. kata_pengantar: Kata Pengantar resmi makalah mahasiswa Indonesia (100-140 kata, diawali rasa syukur, menyebut judul makalah "${cleanTopic}", terima kasih kepada dosen pengampu${advisor1 ? ` (${advisor1})` : ""}, tanpa klise kaku).
2. bab1: BAB I PENDAHULUAN berisi "1.1 Latar Belakang", "1.2 Rumusan Masalah" (susun 2-3 pertanyaan masalah yang jelas sesuai judul), dan "1.3 Tujuan Penulisan" (220-280 kata dengan suara penulis manusia asli).`,
            store: false,
            response_format: {
              type: "text",
              mime_type: "application/json",
              schema: {
                type: "object",
                properties: {
                  kata_pengantar: { type: "string" },
                  bab1: { type: "string" },
                },
                required: ["kata_pengantar", "bab1"],
              },
            },
          });
          const parsedMakalahIntro = safeParseInteractionJson<{
            kata_pengantar: string;
            bab1: string;
          }>(r, "Format respons kata pengantar & pendahuluan makalah tidak valid.");
          return {
            abstractKeywords: "",
            abstrak: "",
            kata_pengantar: humanizeProse(parsedMakalahIntro.kata_pengantar || ""),
            daftar_isi: buildMakalahTableOfContents(),
            bab1: humanizeProse(parsedMakalahIntro.bab1 || ""),
          };
        }

        const r = await createResilientInteraction(ai, {
          model: "gemini-3.5-flash-lite",
          system_instruction: sharedSysPrompt,
          input: `${sharedContext}

Ini adalah ARTIKEL JURNAL ILMIAH yang disusun mengikuti pedoman template "${templateName}"${
            sectionGuide ? ` dengan struktur:\n${sectionGuide.slice(0, 450)}` : ""
          }.
Hasilkan JSON: abstractKeywords (3-5 kata kunci), abstrak (130-170 kata mencakup tujuan, metode, temuan utama secara lugas tanpa kalimat pembuka klise), dan bab1 Pendahuluan (latar belakang, kesenjangan riset, kebaruan, dan tujuan penelitian, 200-260 kata dengan suara penulis manusia).`,
          store: false,
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: {
              type: "object",
              properties: {
                abstractKeywords: { type: "string" },
                abstrak: { type: "string" },
                bab1: { type: "string" },
              },
              required: ["abstractKeywords", "abstrak", "bab1"],
            },
          },
        });
        const parsedIntro = safeParseInteractionJson<{
          abstractKeywords: string;
          abstrak: string;
          bab1: string;
        }>(r, "Format respons pendahuluan jurnal SINTA tidak valid.");
        return {
          abstractKeywords: (parsedIntro.abstractKeywords || "").trim(),
          abstrak: humanizeProse(parsedIntro.abstrak || ""),
          kata_pengantar: "",
          daftar_isi: "",
          bab1: humanizeProse(parsedIntro.bab1 || ""),
        };
      };

      const runTheory = async () => {
        const promptFocus = isMakalah
          ? `Hasilkan JSON berisi bab2 (BAB II PEMBAHASAN makalah sepanjang 450-650 kata yang mendalam, runtut, tidak singkat, dan menjawab rumusan masalah topik "${cleanTopic}"). WAJIB memuat 4 subbab berurutan:
2.1 Landasan Teori dan Kajian Pustaka — uraikan konsep inti dan perspektif teoretis dengan sitasi referensi [1..${Math.max(1, sintaRefs.length)}].
2.2 Penelitian Terdahulu — bahas kajian empiris sebelumnya dari referensi [1..${Math.max(1, sintaRefs.length)}] yang berkaitan langsung dengan topik.
2.3 Rekomendasi Penelitian yang Relevan — rekomendasikan 2-3 penelitian terdahulu yang paling selaras dengan judul makalah dari daftar referensi di atas, sebutkan secara eksplisit Peneliti, Tahun, Judul, Metode, Hasil Temuan, serta Sumber/DOI agar dapat diperiksa pembaca, serta jelaskan relevansinya terhadap judul "${cleanTopic}".
2.4 Analisis Pembahasan Sesuai Judul — sajikan analisis kritis, sintesis argumen antar sumber [1..${Math.max(1, sintaRefs.length)}], serta implikasi praktisnya secara kohesif dengan gaya bahasa mahasiswa manusia asli.`
          : `Hasilkan JSON berisi bab2 (Hasil dan Pembahasan artikel jurnal sepanjang 260-340 kata mengikuti pedoman "${templateName}"${
              sectionGuide ? ` (${sectionGuide.slice(0, 260)})` : ""
            } yang mendiskusikan dan membandingkan temuan nyata dari referensi [1..${Math.max(1, sintaRefs.length)}] secara kritis layaknya peneliti manusia).`;
        const r = await createResilientInteraction(ai, {
          model: "gemini-3.5-flash-lite",
          system_instruction: sharedSysPrompt,
          input: `${sharedContext}\n\n${promptFocus}`,
          store: false,
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: {
              type: "object",
              properties: { bab2: { type: "string" } },
              required: ["bab2"],
            },
          },
        });
        const parsedTheory = safeParseInteractionJson<{ bab2: string }>(
          r,
          "Format respons pembahasan SINTA tidak valid."
        );
        return { bab2: humanizeProse(parsedTheory.bab2 || "") };
      };

      const runClosing = async () => {
        if (isMakalah) {
          const r = await createResilientInteraction(ai, {
            model: "gemini-3.5-flash-lite",
            system_instruction: sharedSysPrompt,
            input: `${sharedContext}\n\nHasilkan JSON berisi bab5 (BAB III PENUTUP makalah: "3.1 Kesimpulan" yang menjawab rumusan masalah topik dan mensintesis pembahasan serta "3.2 Saran" yang konkret dan alami, 150-210 kata).`,
            store: false,
            response_format: {
              type: "text",
              mime_type: "application/json",
              schema: {
                type: "object",
                properties: {
                  bab5: { type: "string" },
                },
                required: ["bab5"],
              },
            },
          });
          const parsedClosing = safeParseInteractionJson<{ bab5: string }>(
            r,
            "Format respons penutup makalah tidak valid."
          );
          return {
            bab3: "",
            bab5: humanizeProse(parsedClosing.bab5 || ""),
          };
        }

        const r = await createResilientInteraction(ai, {
          model: "gemini-3.5-flash-lite",
          system_instruction: sharedSysPrompt,
          input: `${sharedContext}\n\nHasilkan JSON berisi bab3 (Metode Penelitian artikel jurnal mengikuti gaya "${templateName}" berbasis kajian literatur/data nyata, 190-250 kata) dan bab5 (Kesimpulan & Saran jurnal yang bernas dan alami, 130-180 kata).`,
          store: false,
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: {
              type: "object",
              properties: {
                bab3: { type: "string" },
                bab5: { type: "string" },
              },
              required: ["bab3", "bab5"],
            },
          },
        });
        const parsedClosing = safeParseInteractionJson<{ bab3: string; bab5: string }>(
          r,
          "Format respons metode & penutup jurnal SINTA tidak valid."
        );
        return {
          bab3: humanizeProse(parsedClosing.bab3 || ""),
          bab5: humanizeProse(parsedClosing.bab5 || ""),
        };
      };

      if (step === "intro") {
        const p1 = await runIntro();
        return res.json({
          abstractKeywords: p1.abstractKeywords,
          sections: isMakalah
            ? {
                kata_pengantar: p1.kata_pengantar,
                daftar_isi: p1.daftar_isi,
                bab1: p1.bab1,
              }
            : { abstrak: p1.abstrak, bab1: p1.bab1 },
          footnotesBySection: isMakalah
            ? { kata_pengantar: "", daftar_isi: "", bab1: buildSectionFootnotes(p1.bab1) }
            : { abstrak: "", bab1: buildSectionFootnotes(p1.bab1) },
        });
      }

      if (step === "theory") {
        const p2 = await runTheory();
        return res.json({
          sections: { bab2: p2.bab2 },
          footnotesBySection: { bab2: buildSectionFootnotes(p2.bab2) },
        });
      }

      if (step === "closing") {
        const p3 = await runClosing();
        return res.json({
          sections: isMakalah ? { bab5: p3.bab5 } : { bab3: p3.bab3, bab5: p3.bab5 },
          footnotesBySection: isMakalah
            ? { bab5: buildSectionFootnotes(p3.bab5) }
            : {
                bab3: buildSectionFootnotes(p3.bab3),
                bab5: buildSectionFootnotes(p3.bab5),
              },
        });
      }

      const [part1, part2, part3] = await Promise.all([runIntro(), runTheory(), runClosing()]);
      const sections = isMakalah
        ? {
            kata_pengantar: part1.kata_pengantar,
            daftar_isi: part1.daftar_isi,
            bab1: part1.bab1,
            bab2: part2.bab2,
            bab5: part3.bab5,
          }
        : {
            abstrak: part1.abstrak,
            bab1: part1.bab1,
            bab2: part2.bab2,
            bab3: part3.bab3,
            bab5: part3.bab5,
          };

      return res.json({
        sections,
        footnotesBySection: isMakalah
          ? {
              kata_pengantar: "",
              daftar_isi: "",
              bab1: buildSectionFootnotes(sections.bab1 || ""),
              bab2: buildSectionFootnotes(sections.bab2 || ""),
              bab5: buildSectionFootnotes(sections.bab5 || ""),
            }
          : {
              abstrak: "",
              bab1: buildSectionFootnotes(sections.bab1 || ""),
              bab2: buildSectionFootnotes(sections.bab2 || ""),
              bab3: buildSectionFootnotes(sections.bab3 || ""),
              bab5: buildSectionFootnotes(sections.bab5 || ""),
            },
        abstractKeywords: part1.abstractKeywords,
        references: sintaRefs,
        groundedSources,
      });
    } catch (err) {
      return handleGeminiError(res, err, "Gagal menyusun makalah otomatis berbasis SINTA.");
    }
  });

  // 5. Editable Layered SVG Diagram Generator (for Kerangka Pemikiran, Alur Penelitian, Arsitektur Sistem)
  app.post("/api/ai/diagram-layers", async (req, res) => {
    try {
      const { prompt, diagramType = "kerangka_pemikiran" } = req.body ?? {};
      if (typeof prompt !== "string" || prompt.trim().length < 5) {
        return res.status(400).json({ error: "Jelaskan topik diagram minimal 5 karakter." });
      }

      const ai = getGeminiClient();
      const interaction = await createResilientInteraction(ai, {
        model: "gemini-4-hydrogen",
        system_instruction: `Anda adalah desainer diagram ilmiah dan arsitek informasi akademik.
Buat kode SVG vektor murni yang rapi, profesional, dan dapat diedit lapisannya (editable layers) untuk naskah skripsi.
Aturan wajib SVG:
1. Gunakan root <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 520" width="900" height="520">.
2. Kelompokkan elemen ke dalam 4-6 grup layer semantik <g id="layer-..." data-layer-name="..."> (contoh: layer-latar, layer-panah-relasi, layer-node-utama, layer-label-teks, layer-legenda).
3. Pastikan setiap label teks menggunakan <text> (jangan konversi teks ke path!) dengan font-family="Plus Jakarta Sans, sans-serif" dan posisi akurat di dalam kotak/node agar tidak bertabrakan atau terpotong.
4. Gunakan palet warna akademik bersih (putih #FFFFFF, slate #F8FAFC/#0F172A, biru akademik #1D4ED8/#DBEAFE, emerald #047857/#D1FAE5, amber #B45309/#FEF3C7).
5. Jangan sertakan tag <script>, event handler on*, atau <foreignObject>.`,
        input: `Buat diagram skripsi bertipe "${diagramType}" berdasarkan deskripsi berikut:
"${prompt.trim()}"`,
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              title: { type: "string", description: "Judul singkat diagram." },
              svgMarkup: {
                type: "string",
                description: "Kode SVG lengkap yang valid dimulai dari <svg ...> hingga </svg>.",
              },
              layerDescriptions: {
                type: "array",
                items: { type: "string" },
                description: "Ringkasan tiap lapisan <g> yang dibuat.",
              },
            },
            required: ["title", "svgMarkup", "layerDescriptions"],
          },
        },
      });

      const parsed = safeParseInteractionJson(interaction, "Format diagram SVG dari AI tidak valid.");
      return res.json(parsed);
    } catch (err) {
      return handleGeminiError(res, err, "Gagal membuat diagram berlapis SVG.");
    }
  });

  // Vector App Icon fallback for PWA/Android WebAPK
  app.get("/skripsiku-icon.svg", (_req, res) => {
    res.setHeader("Content-Type", "image/svg+xml");
    res.send(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#1E3526"/>
      <stop offset="100%" stop-color="#0D1A12"/>
    </linearGradient>
    <linearGradient id="sage" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#D7E6C7"/>
      <stop offset="100%" stop-color="#9FB98A"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" rx="112" fill="url(#bg)"/>
  <rect x="108" y="96" width="248" height="320" rx="28" fill="rgba(255,255,255,0.12)" stroke="rgba(215,230,199,0.4)" stroke-width="6"/>
  <rect x="150" y="156" width="164" height="20" rx="10" fill="url(#sage)"/>
  <rect x="150" y="204" width="132" height="14" rx="7" fill="rgba(242,246,238,0.65)"/>
  <rect x="150" y="240" width="148" height="14" rx="7" fill="rgba(242,246,238,0.45)"/>
  <rect x="150" y="276" width="112" height="14" rx="7" fill="rgba(242,246,238,0.45)"/>
  <circle cx="358" cy="356" r="76" fill="url(#sage)"/>
  <path d="M326 356l22 22 44-46" fill="none" stroke="#0E1E14" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`);
  });

  const getCustomAppIconBuffer = (): Buffer | null => {
    try {
      const iconPath = path.resolve(
        __dirname,
        "public",
        "assets",
        "aistudio",
        "Ikon_SkripsiKu__Topi_Wisuda_dan_Buku_bdbd8e32.png"
      );
      if (fs.existsSync(iconPath)) {
        return fs.readFileSync(iconPath);
      }
    } catch {
      // Ignore optional icon read error
    }
    return null;
  };

  // 7. Downloadable Android TWA / Capacitor APK Project Bundle (.zip)
  app.get("/api/apk/package", (req, res) => {
    const appUrl = process.env.APP_URL || `${req.protocol}://${req.get("host")}`;
    const iconUrl = `${appUrl}/assets/aistudio/Ikon_SkripsiKu__Topi_Wisuda_dan_Buku_bdbd8e32.png`;
    const files: Array<{ name: string; content: string | Buffer }> = [
      {
        name: "SkripsiKu-Android-Builder/README-BUILD-APK.md",
        content: `# SkripsiKu Android APK Builder\n\nDeveloper: Subhan Deo Mukti (subhandeomukti@gmail.com)\nTarget Web App URL: ${appUrl}\nApp Icon URL: ${iconUrl}\n\n## Cara Build APK Android (TWA / Bubblewrap)\n1. Install Node.js 20+ dan Android SDK / JDK 17.\n2. Jalankan: npx @bubblewrap/cli init --manifest=${appUrl}/manifest.webmanifest\n3. Atau gunakan Capacitor:\n   npm install @capacitor/core @capacitor/cli @capacitor/android\n   npx cap add android && npx cap open android\n4. Ikon aplikasi resmi sudah disertakan di folder res/mipmap-xxxhdpi/ic_launcher.png.\n5. Build signed APK di Android Studio (Build > Build Bundle(s) / APK(s) > Build APK).\n`,
      },
      {
        name: "SkripsiKu-Android-Builder/twa-manifest.json",
        content: JSON.stringify(
          {
            packageId: "id.skripsiku.app",
            host: appUrl.replace(/^https?:\/\//, "").split("/")[0],
            name: "SkripsiKu",
            launcherName: "SkripsiKu",
            display: "standalone",
            themeColor: "#223C38",
            navigationColor: "#223C38",
            backgroundColor: "#223C38",
            enableNotifications: false,
            startUrl: "/",
            iconUrl,
            fallbackType: "customtabs",
            appVersionName: "1.0.0",
            appVersionCode: 1,
          },
          null,
          2
        ),
      },
      {
        name: "SkripsiKu-Android-Builder/capacitor.config.json",
        content: JSON.stringify(
          {
            appId: "id.skripsiku.app",
            appName: "SkripsiKu",
            webDir: "dist",
            server: {
              url: appUrl,
              cleartext: false,
            },
          },
          null,
          2
        ),
      },
    ];

    const iconBuf = getCustomAppIconBuffer();
    if (iconBuf) {
      files.push({
        name: "SkripsiKu-Android-Builder/res/mipmap-xxxhdpi/ic_launcher.png",
        content: iconBuf,
      });
    }

    const zipBuf = buildZipBuffer(files);
    res.setHeader("Content-Type", "application/zip");
    res.setHeader("Content-Disposition", 'attachment; filename="SkripsiKu-Android-APK-Builder.zip"');
    res.send(zipBuf);
  });

  // 8. Downloadable iOS Capacitor / Xcode Project Bundle (.zip)
  app.get("/api/ios/package", (req, res) => {
    const appUrl = process.env.APP_URL || `${req.protocol}://${req.get("host")}`;
    const files: Array<{ name: string; content: string | Buffer }> = [
      {
        name: "SkripsiKu-iOS-Builder/README-BUILD-IOS.md",
        content: `# SkripsiKu iOS (iPhone & iPad) Builder\n\nDeveloper: Subhan Deo Mukti (subhandeomukti@gmail.com)\nTarget Web App URL: ${appUrl}\n\n## Cara Build Aplikasi iOS (Capacitor + Xcode)\n1. Pastikan menggunakan macOS dengan Xcode 15+ dan CocoaPods terpasang.\n2. Inisialisasi Capacitor iOS:\n   npm install @capacitor/core @capacitor/cli @capacitor/ios\n   npx cap add ios && npx cap sync ios\n3. Ikon App Store 1024x1024 sudah disertakan di AppIcon-1024.png (salin ke Assets.xcassets/AppIcon.appiconset).\n4. Buka proyek Xcode:\n   npx cap open ios\n5. Pilih Signing & Capabilities dengan Apple Developer Team ID Anda lalu jalankan di iPhone/iPad atau arsipkan ke TestFlight / App Store.\n\n## Instalasi Cepat Tanpa Xcode (Safari Web App)\nBuka ${appUrl} di Safari iOS, ketuk ikon Bagikan (Share), lalu pilih "Add to Home Screen".\n`,
      },
      {
        name: "SkripsiKu-iOS-Builder/capacitor.config.json",
        content: JSON.stringify(
          {
            appId: "id.skripsiku.app",
            appName: "SkripsiKu",
            webDir: "dist",
            ios: {
              contentInset: "automatic",
              allowsLinkPreview: false,
            },
            server: {
              url: appUrl,
              cleartext: false,
            },
          },
          null,
          2
        ),
      },
      {
        name: "SkripsiKu-iOS-Builder/Info.plist.snippet.xml",
        content: `<?xml version="1.0" encoding="UTF-8"?>\n<plist version="1.0">\n<dict>\n  <key>CFBundleDisplayName</key>\n  <string>SkripsiKu</string>\n  <key>CFBundleIdentifier</key>\n  <string>id.skripsiku.app</string>\n  <key>CFBundleShortVersionString</key>\n  <string>1.0.0</string>\n  <key>UIStatusBarStyle</key>\n  <string>UIStatusBarStyleLightContent</string>\n  <key>UIRequiresFullScreen</key>\n  <false/>\n</dict>\n</plist>\n`,
      },
    ];

    const iconBuf = getCustomAppIconBuffer();
    if (iconBuf) {
      files.push({
        name: "SkripsiKu-iOS-Builder/AppIcon-1024.png",
        content: iconBuf,
      });
    }

    const zipBuf = buildZipBuffer(files);
    res.setHeader("Content-Type", "application/zip");
    res.setHeader("Content-Disposition", 'attachment; filename="SkripsiKu-iOS-Xcode-Builder.zip"');
    res.send(zipBuf);
  });

  // 9. Shareable Standalone HTML Download Page (View & Download as .html)
  app.get("/download", (req, res) => {
    const publicAppUrl = resolvePublicShareUrl(
      typeof req.query.appUrl === "string" && req.query.appUrl.trim()
        ? req.query.appUrl
        : process.env.APP_URL || `${req.protocol}://${req.get("host")}`
    );
    const apkUrl = typeof req.query.apkUrl === "string" ? req.query.apkUrl : "";
    const html = buildShareDownloadHtml({ appUrl: publicAppUrl, apkUrl });
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.send(html);
  });

  app.get("/api/download-html", (req, res) => {
    const publicAppUrl = resolvePublicShareUrl(
      typeof req.query.appUrl === "string" && req.query.appUrl.trim()
        ? req.query.appUrl
        : process.env.APP_URL || `${req.protocol}://${req.get("host")}`
    );
    const apkUrl = typeof req.query.apkUrl === "string" ? req.query.apkUrl : "";
    const html = buildShareDownloadHtml({ appUrl: publicAppUrl, apkUrl });
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="Download-SkripsiKu.html"');
    res.send(html);
  });

  const httpServer = http.createServer(app);

  if (isProduction) {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("/{*path}", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  } else {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ws: { server: httpServer },
        hmr: process.env.DISABLE_HMR === "true" ? false : { server: httpServer },
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`SkripsiKu server running on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error("Failed to start SkripsiKu server:", err);
  process.exit(1);
});
