export type DocType = 'skripsi' | 'makalah' | 'jurnal';

export type ReferenceMode = 'sitasi' | 'catatan_kaki';

export type ChapterKey =
  | 'kata_pengantar'
  | 'daftar_isi'
  | 'abstrak'
  | 'bab1'
  | 'bab2'
  | 'bab3'
  | 'bab4'
  | 'bab5';

export type ChapterStatus = 'draft' | 'review' | 'final';

export type CitationStyle = 'APA7' | 'IEEE' | 'Chicago' | 'Harvard';

export type ReferenceSourceType = 'journal' | 'conference' | 'book' | 'thesis' | 'website';

export type AuditStatus = 'unchecked' | 'valid' | 'warning' | 'error';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  university?: string;
  faculty?: string;
  program?: string;
  nim?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CustomTemplateDoc {
  id: string;
  ownerId: string;
  name: string;
  shortName: string;
  city?: string;
  citationStyle: CitationStyle;
  referenceMode: ReferenceMode;
  fontFamily: string;
  fontSizePt: number;
  lineSpacing: number;
  marginTop?: number;
  marginLeft?: number;
  marginBottom?: number;
  marginRight?: number;
  paperSize: 'A4' | 'Letter';
  columnCount?: 1 | 2;
  highlightsText?: string;
  sectionGuide?: string;
  sourceFileName?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type CoverLogoPosition = 'above_title' | 'below_title' | 'below_author';

export interface Thesis {
  id: string;
  ownerId: string;
  docType?: DocType;
  referenceMode?: ReferenceMode;
  title: string;
  subtitle?: string;
  authorName: string;
  nim?: string;
  university?: string;
  faculty?: string;
  department?: string;
  advisor1?: string;
  advisor2?: string;
  year?: string;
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
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ThesisChapter {
  chapterKey: ChapterKey;
  thesisId: string;
  ownerId: string;
  title: string;
  content: string;
  footnotesText?: string;
  wordCount: number;
  status: ChapterStatus;
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ThesisReference {
  id: string;
  thesisId: string;
  ownerId: string;
  title: string;
  authors: string;
  year: string;
  journal?: string;
  volume?: string;
  issue?: string;
  pages?: string;
  doi?: string;
  url?: string;
  publisherCity?: string;
  directQuote?: string;
  sintaRank?: string;
  sourceType: ReferenceSourceType;
  auditStatus: AuditStatus;
  auditNotes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ThesisDiagram {
  id: string;
  thesisId: string;
  ownerId: string;
  title: string;
  diagramType: string;
  svgMarkup: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface JournalSearchResult {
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
  indexSource: 'OpenAlex Global' | 'Crossref' | 'SINTA / Garuda';
  isOpenAccess?: boolean;
}

export interface ChapterGuideline {
  heading: string;
  targetWords: number;
  sections: string[];
  starterPrompt: string;
}

export interface CampusTemplate {
  id: string;
  name: string;
  shortName: string;
  city: string;
  citationStyle: CitationStyle;
  referenceMode?: ReferenceMode;
  isCustom?: boolean;
  sourceFileName?: string;
  sectionGuide?: string;
  fontFamily: string;
  fontSizePt: number;
  lineSpacing: number;
  marginsCm: {
    top: number;
    left: number;
    bottom: number;
    right: number;
  };
  paperSize: 'A4' | 'Letter';
  columnCount?: 1 | 2;
  chapterGuidelines: Record<ChapterKey, ChapterGuideline>;
  highlights: string[];
}
