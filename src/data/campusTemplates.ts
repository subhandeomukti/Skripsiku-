import type { CampusTemplate, ChapterKey, CustomTemplateDoc, DocType } from '../types/thesis';

export const CHAPTER_ORDER: ChapterKey[] = ['abstrak', 'bab1', 'bab2', 'bab3', 'bab4', 'bab5'];

export const MAKALAH_ORDER: ChapterKey[] = ['kata_pengantar', 'daftar_isi', 'bab1', 'bab2', 'bab5'];

export const JURNAL_ORDER: ChapterKey[] = ['abstrak', 'bab1', 'bab3', 'bab2', 'bab5'];

export const CHAPTER_LABELS: Record<ChapterKey, string> = {
  kata_pengantar: 'Kata Pengantar',
  daftar_isi: 'Daftar Isi',
  abstrak: 'Abstrak',
  bab1: 'Bab I · Pendahuluan',
  bab2: 'Bab II · Tinjauan Pustaka',
  bab3: 'Bab III · Metodologi',
  bab4: 'Bab IV · Hasil & Pembahasan',
  bab5: 'Bab V · Penutup',
};

export const MAKALAH_LABELS: Record<ChapterKey, string> = {
  kata_pengantar: 'Kata Pengantar',
  daftar_isi: 'Daftar Isi',
  abstrak: 'Abstrak',
  bab1: 'Bab I · Pendahuluan',
  bab2: 'Bab II · Pembahasan',
  bab3: 'Bab Tambahan',
  bab4: 'Bab Tambahan II',
  bab5: 'Bab III · Penutup',
};

export const JURNAL_LABELS: Record<ChapterKey, string> = {
  kata_pengantar: 'Kata Pengantar',
  daftar_isi: 'Daftar Isi',
  abstrak: 'Abstrak & Kata Kunci',
  bab1: '1. Pendahuluan',
  bab2: '3. Hasil & Pembahasan',
  bab3: '2. Metode Penelitian',
  bab4: 'Pembahasan Lanjutan',
  bab5: '4. Kesimpulan & Saran',
};

export const MAKALAH_HEADINGS: Record<ChapterKey, string> = {
  kata_pengantar: 'KATA PENGANTAR',
  daftar_isi: 'DAFTAR ISI',
  abstrak: 'ABSTRAK',
  bab1: 'BAB I\nPENDAHULUAN',
  bab2: 'BAB II\nPEMBAHASAN',
  bab3: 'BAB TAMBAHAN',
  bab4: 'BAB TAMBAHAN II',
  bab5: 'BAB III\nPENUTUP',
};

export const JURNAL_HEADINGS: Record<ChapterKey, string> = {
  kata_pengantar: 'KATA PENGANTAR',
  daftar_isi: 'DAFTAR ISI',
  abstrak: 'ABSTRAK',
  bab1: '1. PENDAHULUAN',
  bab2: '3. HASIL DAN PEMBAHASAN',
  bab3: '2. METODE PENELITIAN',
  bab4: 'PEMBAHASAN LANJUTAN',
  bab5: '4. KESIMPULAN DAN SARAN',
};

export const MAKALAH_DEFAULT_MARGINS = { top: 4, left: 3, bottom: 3, right: 3 };

export const MAKALAH_STARTERS: Record<ChapterKey, string> = {
  kata_pengantar:
    'Puji syukur penulis panjatkan ke hadirat Tuhan Yang Maha Esa atas rahmat dan karunia-Nya sehingga makalah yang berjudul "..." ini dapat diselesaikan tepat waktu.\n\nPenulis mengucapkan terima kasih kepada dosen pengampu serta seluruh pihak yang telah membantu dalam penyusunan makalah ini. Penulis menyadari bahwa makalah ini masih memiliki keterbatasan, sehingga kritik dan saran yang membangun sangat diharapkan.',
  daftar_isi:
    'HALAMAN JUDUL / COVER\nKATA PENGANTAR\nDAFTAR ISI\nBAB I PENDAHULUAN\n  1.1 Latar Belakang\n  1.2 Rumusan Masalah\n  1.3 Tujuan Penulisan\nBAB II PEMBAHASAN\n  2.1 Landasan Teori dan Kajian Pustaka\n  2.2 Penelitian Terdahulu\n  2.3 Rekomendasi Penelitian yang Relevan\n  2.4 Analisis Pembahasan Sesuai Judul\nBAB III PENUTUP\n  3.1 Kesimpulan\n  3.2 Saran\nDAFTAR PUSTAKA',
  abstrak: '',
  bab1:
    '1.1 Latar Belakang\nTopik mengenai...\n\n1.2 Rumusan Masalah\n1. Bagaimana...\n2. Apa saja...\n\n1.3 Tujuan Penulisan\nMakalah ini bertujuan untuk...',
  bab2:
    '2.1 Landasan Teori dan Kajian Pustaka\nSecara konseptual...\n\n2.2 Penelitian Terdahulu\nBeberapa studi ilmiah terdahulu yang mengkaji topik ini...\n\n2.3 Rekomendasi Penelitian yang Relevan\nPenelitian rujukan yang paling sesuai dengan judul makalah ini antara lain...\n\n2.4 Pembahasan Utama\nBerdasarkan analisis literatur dan data pendukung...',
  bab3: '',
  bab4: '',
  bab5:
    '3.1 Kesimpulan\nBerdasarkan pembahasan di atas, dapat disimpulkan bahwa...\n\n3.2 Saran\nPenulisan selanjutnya disarankan untuk...',
};

export const JURNAL_STARTERS: Record<ChapterKey, string> = {
  kata_pengantar: '',
  daftar_isi: '',
  abstrak:
    'Artikel ini membahas mengenai...\n\nTujuan penelitian adalah untuk...\n\nMetode kajian dilakukan melalui...\n\nHasil analisis menunjukkan bahwa...',
  bab1:
    'Artikel ini mengkaji fenomena...\n\nKesenjangan penelitian terdahulu terletak pada...\n\nTujuan kajian ini adalah menganalisis...',
  bab2:
    '3.1 Temuan Utama\nBerdasarkan hasil sintesis literatur ilmiah...\n\n3.2 Diskusi dan Implikasi\nTemuan ini selaras dengan studi terdahulu...',
  bab3:
    'Penelitian ini menggunakan pendekatan kajian pustaka sistematis / analisis deskriptif kualitatif terhadap publikasi ilmiah ber-DOI aktif...',
  bab4: '',
  bab5:
    'Berdasarkan hasil dan pembahasan, dapat disimpulkan bahwa...\n\nPenelitian selanjutnya diharapkan memperluas kajian empiris...',
};

export function getDocOrder(docType?: DocType): ChapterKey[] {
  if (docType === 'makalah') return MAKALAH_ORDER;
  if (docType === 'jurnal') return JURNAL_ORDER;
  return CHAPTER_ORDER;
}

export function getDocLabel(docType: DocType | undefined, key: ChapterKey): string {
  if (docType === 'makalah') return MAKALAH_LABELS[key];
  if (docType === 'jurnal') return JURNAL_LABELS[key];
  return CHAPTER_LABELS[key];
}

export function getDocHeading(docType: DocType | undefined, key: ChapterKey, template: CampusTemplate): string {
  if (docType === 'makalah') return MAKALAH_HEADINGS[key];
  if (docType === 'jurnal') return JURNAL_HEADINGS[key];
  return template.chapterGuidelines[key].heading;
}

export function getDocStarter(docType: DocType | undefined, key: ChapterKey, template: CampusTemplate): string {
  if (docType === 'makalah') return MAKALAH_STARTERS[key] || '';
  if (docType === 'jurnal') return JURNAL_STARTERS[key] || '';
  return template.chapterGuidelines[key].starterPrompt;
}

const BASE_CHAPTER_GUIDELINES: CampusTemplate['chapterGuidelines'] = {
  kata_pengantar: {
    heading: 'KATA PENGANTAR',
    targetWords: 150,
    sections: ['Ucapan syukur', 'Tujuan penyusunan makalah', 'Ucapan terima kasih dosen/pihak terkait', 'Harapan kritik & saran'],
    starterPrompt: MAKALAH_STARTERS.kata_pengantar,
  },
  daftar_isi: {
    heading: 'DAFTAR ISI',
    targetWords: 60,
    sections: ['Cover / Sampul', 'Kata Pengantar', 'Daftar Isi', 'Bab I Pendahuluan', 'Bab II Pembahasan', 'Bab III Penutup', 'Daftar Pustaka'],
    starterPrompt: MAKALAH_STARTERS.daftar_isi,
  },
  abstrak: {
    heading: 'ABSTRAK',
    targetWords: 250,
    sections: ['Latar belakang singkat', 'Tujuan penelitian', 'Metode yang digunakan', 'Temuan utama & kesimpulan', 'Kata kunci (3–5 kata)'],
    starterPrompt:
      'Penelitian ini dilatarbelakangi oleh...\n\nTujuan dari penelitian ini adalah untuk...\n\nMetode yang digunakan meliputi...\n\nHasil penelitian menunjukkan bahwa...\n\nKata kunci: ...',
  },
  bab1: {
    heading: 'BAB I PENDAHULUAN',
    targetWords: 1500,
    sections: ['1.1 Latar Belakang Masalah', '1.2 Rumusan Masalah', '1.3 Tujuan Penelitian', '1.4 Manfaat Penelitian', '1.5 Batasan Masalah'],
    starterPrompt:
      '1.1 Latar Belakang Masalah\nPerkembangan...\n\n1.2 Rumusan Masalah\n1. Bagaimana...\n2. Sejauh mana...\n\n1.3 Tujuan Penelitian\n1. Menganalisis...\n2. Mengevaluasi...\n\n1.4 Manfaat Penelitian\nManfaat teoretis dan praktis...\n\n1.5 Batasan Masalah\nRuang lingkup penelitian dibatasi pada...',
  },
  bab2: {
    heading: 'BAB II TINJAUAN PUSTAKA',
    targetWords: 3000,
    sections: ['2.1 Penelitian Terdahulu', '2.2 Landasan Teori', '2.3 Kerangka Pemikiran', '2.4 Hipotesis Penelitian (jika kuantitatif)'],
    starterPrompt:
      '2.1 Penelitian Terdahulu\nBeberapa studi terdahulu yang relevan antara lain...\n\n2.2 Landasan Teori\nKonsep utama dalam penelitian ini mencakup...\n\n2.3 Kerangka Pemikiran\nAlur hubungan antarvariabel dirumuskan sebagai berikut...',
  },
  bab3: {
    heading: 'BAB III METODOLOGI PENELITIAN',
    targetWords: 2000,
    sections: ['3.1 Jenis & Desain Penelitian', '3.2 Populasi, Sampel, atau Objek', '3.3 Teknik Pengumpulan Data', '3.4 Instrumen & Validitas', '3.5 Teknik Analisis Data'],
    starterPrompt:
      '3.1 Desain Penelitian\nPenelitian ini menggunakan pendekatan...\n\n3.2 Lokasi dan Subjek Penelitian\nPopulasi serta teknik penentuan sampel...\n\n3.3 Teknik Pengumpulan Data\nData dikumpulkan melalui...\n\n3.4 Teknik Analisis Data\nTahapan analisis data meliputi...',
  },
  bab4: {
    heading: 'BAB IV HASIL DAN PEMBAHASAN',
    targetWords: 3500,
    sections: ['4.1 Gambaran Umum Objek', '4.2 Penyajian Data & Hasil Uji', '4.3 Pembahasan Temuan', '4.4 Komparasi dengan Penelitian Terdahulu'],
    starterPrompt:
      '4.1 Gambaran Umum Objek Penelitian\nDeskripsi profil objek penelitian...\n\n4.2 Hasil Penelitian\nBerdasarkan pengujian dan pengolahan data diperoleh hasil...\n\n4.3 Pembahasan\nTemuan utama ini sejalan dengan teori yang dikemukakan oleh...',
  },
  bab5: {
    heading: 'BAB V PENUTUP',
    targetWords: 800,
    sections: ['5.1 Kesimpulan', '5.2 Keterbatasan Penelitian', '5.3 Saran Akademis & Praktis'],
    starterPrompt:
      '5.1 Kesimpulan\nBerdasarkan hasil analisis dan pembahasan, dapat disimpulkan bahwa...\n\n5.2 Keterbatasan Penelitian\nPenelitian ini memiliki beberapa keterbatasan antara lain...\n\n5.3 Saran\nSaran untuk penelitian lanjutan dan pihak praktisi...',
  },
};

export const CAMPUS_TEMPLATES: CampusTemplate[] = [
  {
    id: 'makalah_standar',
    name: 'Standar Makalah Nasional (A4 · Margin 4-3-3-3 cm)',
    shortName: 'Makalah A4',
    city: 'Nasional',
    citationStyle: 'APA7',
    referenceMode: 'sitasi',
    fontFamily: 'Times New Roman',
    fontSizePt: 12,
    lineSpacing: 1.5,
    marginsCm: { top: 4, left: 3, bottom: 3, right: 3 },
    paperSize: 'A4',
    columnCount: 1,
    chapterGuidelines: BASE_CHAPTER_GUIDELINES,
    highlights: [
      'Ukuran kertas A4 (21 × 29,7 cm)',
      'Margin standar: Atas 4 cm · Kiri 3 cm · Kanan 3 cm · Bawah 3 cm',
      'Times New Roman 12 pt · Spasi 1,5',
      'Tata letak otomatis: Cover → Kata Pengantar → Daftar Isi → Bab I–III → Daftar Pustaka',
    ],
  },
  {
    id: 'sn_dikti',
    name: 'Standar Nasional Karya Ilmiah (SN-Dikti)',
    shortName: 'SN-Dikti',
    city: 'Nasional',
    citationStyle: 'APA7',
    referenceMode: 'sitasi',
    fontFamily: 'Times New Roman',
    fontSizePt: 12,
    lineSpacing: 1.5,
    marginsCm: { top: 4, left: 4, bottom: 3, right: 3 },
    paperSize: 'A4',
    columnCount: 1,
    chapterGuidelines: BASE_CHAPTER_GUIDELINES,
    highlights: [
      'Kertas A4 · Margin 4-4-3-3 cm',
      'Times New Roman 12 pt · Spasi 1,5',
      'Abstrak 1 spasi maksimal 250 kata',
      'Format sitasi APA edisi ke-7',
    ],
  },
  {
    id: 'ui_pedoman',
    name: 'Universitas Indonesia (UI) — Pedoman TA',
    shortName: 'UI',
    city: 'Depok',
    citationStyle: 'APA7',
    referenceMode: 'sitasi',
    fontFamily: 'Times New Roman',
    fontSizePt: 12,
    lineSpacing: 1.5,
    marginsCm: { top: 3, left: 4, bottom: 3, right: 3 },
    paperSize: 'A4',
    chapterGuidelines: BASE_CHAPTER_GUIDELINES,
    highlights: [
      'Kertas A4 · Margin Atas/Bawah/Kanan 3 cm, Kiri 4 cm',
      'Times New Roman 12 pt · Spasi 1,5',
      'Penomoran halaman romawi kecil untuk awal, angka untuk isi',
      'Sitasi APA 7 atau gaya fakultas terkait',
    ],
  },
  {
    id: 'ugm_pedoman',
    name: 'Universitas Gadjah Mada (UGM)',
    shortName: 'UGM',
    city: 'Yogyakarta',
    citationStyle: 'Harvard',
    referenceMode: 'sitasi',
    fontFamily: 'Times New Roman',
    fontSizePt: 12,
    lineSpacing: 2.0,
    marginsCm: { top: 4, left: 4, bottom: 3, right: 3 },
    paperSize: 'A4',
    chapterGuidelines: BASE_CHAPTER_GUIDELINES,
    highlights: [
      'Kertas A4 80 gsm · Margin 4-4-3-3 cm',
      'Times New Roman 12 pt · Spasi ganda (2,0)',
      'Abstrak Indonesia & Inggris 1 spasi',
      'Sistem sitasi Harvard (Author-Date)',
    ],
  },
  {
    id: 'itb_pedoman',
    name: 'Institut Teknologi Bandung (ITB)',
    shortName: 'ITB',
    city: 'Bandung',
    citationStyle: 'IEEE',
    referenceMode: 'sitasi',
    fontFamily: 'Times New Roman',
    fontSizePt: 12,
    lineSpacing: 1.5,
    marginsCm: { top: 3, left: 4, bottom: 3, right: 2.5 },
    paperSize: 'A4',
    chapterGuidelines: BASE_CHAPTER_GUIDELINES,
    highlights: [
      'Kertas A4 · Margin 3-4-3-2,5 cm',
      'Penomoran gambar/tabel berbasis bab (Gambar II.1)',
      'Abstrak maksimal 250 kata beserta kata kunci',
      'Rekomendasi sitasi IEEE bernomor [1]',
    ],
  },
  {
    id: 'ub_pedoman',
    name: 'Universitas Brawijaya (UB)',
    shortName: 'UB',
    city: 'Malang',
    citationStyle: 'APA7',
    referenceMode: 'sitasi',
    fontFamily: 'Times New Roman',
    fontSizePt: 12,
    lineSpacing: 1.5,
    marginsCm: { top: 4, left: 4, bottom: 3, right: 3 },
    paperSize: 'A4',
    chapterGuidelines: BASE_CHAPTER_GUIDELINES,
    highlights: [
      'Kertas A4 · Margin 4-4-3-3 cm',
      'Times New Roman 12 pt · Spasi 1,5',
      'Paragraf menjorok 1,2 cm atau 7 ketukan',
      'Sitasi APA 7 / Harvard konsisten',
    ],
  },
  {
    id: 'ipb_pedoman',
    name: 'IPB University — PPKI Edisi Terbaru',
    shortName: 'IPB',
    city: 'Bogor',
    citationStyle: 'Chicago',
    referenceMode: 'catatan_kaki',
    fontFamily: 'Times New Roman',
    fontSizePt: 12,
    lineSpacing: 1.5,
    marginsCm: { top: 3, left: 3.5, bottom: 3, right: 3 },
    paperSize: 'A4',
    chapterGuidelines: BASE_CHAPTER_GUIDELINES,
    highlights: [
      'Kertas A4 · Margin 3-3,5-3-3 cm (PPKI IPB)',
      'Bahasa Indonesia baku sesuai KBBI & PUEBI/EYD V',
      'Tabel tanpa garis vertikal (gaya jurnal ilmiah)',
      'Mendukung catatan kaki / gaya Chicago konsisten',
    ],
  },
];

export function customDocToCampusTemplate(doc: CustomTemplateDoc): CampusTemplate {
  const highlights = (doc.highlightsText || '')
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);

  return {
    id: doc.id,
    name: doc.name,
    shortName: doc.shortName,
    city: doc.city || 'Template Unggahan',
    citationStyle: doc.citationStyle,
    referenceMode: doc.referenceMode,
    isCustom: true,
    sourceFileName: doc.sourceFileName,
    sectionGuide: doc.sectionGuide,
    fontFamily: doc.fontFamily || 'Times New Roman',
    fontSizePt: doc.fontSizePt || 12,
    lineSpacing: doc.lineSpacing || 1.5,
    marginsCm: {
      top: doc.marginTop ?? 3,
      left: doc.marginLeft ?? 4,
      bottom: doc.marginBottom ?? 3,
      right: doc.marginRight ?? 3,
    },
    paperSize: doc.paperSize || 'A4',
    columnCount: doc.columnCount === 2 ? 2 : 1,
    chapterGuidelines: BASE_CHAPTER_GUIDELINES,
    highlights:
      highlights.length > 0
        ? highlights
        : [
            `Kertas ${doc.paperSize} · Margin ${doc.marginTop ?? 3}-${doc.marginLeft ?? 4}-${doc.marginBottom ?? 3}-${doc.marginRight ?? 3} cm`,
            `${doc.fontFamily} ${doc.fontSizePt} pt · Spasi ${doc.lineSpacing}${doc.columnCount === 2 ? ' · 2 Kolom' : ''}`,
            `Rujukan: ${doc.referenceMode === 'catatan_kaki' ? 'Catatan Kaki' : 'Sitasi Dalam Teks'} (${doc.citationStyle})`,
          ],
  };
}

export function getTemplateById(
  templateId: string,
  customTemplates: CustomTemplateDoc[] = []
): CampusTemplate {
  const customMatch = customTemplates.find((c) => c.id === templateId);
  if (customMatch) return customDocToCampusTemplate(customMatch);
  return CAMPUS_TEMPLATES.find((t) => t.id === templateId) || CAMPUS_TEMPLATES[0];
}
