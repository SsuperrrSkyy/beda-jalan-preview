// Single source for wording, contact links, API endpoint, packages, and seed reviews.
export const API_BASE = 'https://api-adentify.vokara.sbs';
export const CTA_LABEL = 'Mulai Tes Minatku';
export const CTA_MICRO = 'Tes minat gratis 3 menit untuk tahu kamu lebih condong ke IPA, IPS, atau dua-duanya.';

// Share link (FR-17): clean page URL + share-only UTM, no name or type in the URL.
export const SHARE_UTM = 'utm_source=share&utm_medium=referral&utm_campaign=beda_jalan_satu_tujuan&utm_content=peta_minat';

// WhatsApp contact link.
export const WHATSAPP = {
  phone: '6288210959147',
  display: '+62 882-1095-9147',
  defaultText: 'Halo, saya baru melihat Tes Peta Minat Beda Jalan Satu Tujuan dan ingin bertanya seputar paket belajar Ruangguru.',
};

export function waLink(text = WHATSAPP.defaultText) {
  return `https://wa.me/${WHATSAPP.phone}?text=${encodeURIComponent(text)}`;
}

// Official Ruangbelajar SMA reference tiers (sourced from ruangguru.com).
export const PACKAGES = [
  {
    id: 'rb-semester',
    name: 'ruangbelajar SMA/SMK',
    tag: 'Semester',
    duration: '1 Semester (6 bulan)',
    normalPrice: 1018000,
    price: 499000,
    discountLabel: 'Hemat 51%',
    badge: '',
    summary: 'Cocok buat mulai mendalami konsep dasar mapel pilihanmu.',
    features: [
      'Ribuan video belajar adaptif ADAPTO (IPA & IPS)',
      'Rangkuman infografis dan bank latihan soal',
      'Kuis akhir bab dengan pembahasan lengkap',
    ],
  },
  {
    id: 'rb-master-to',
    name: 'ruangbelajar SMA + Tryout Premium',
    tag: 'TKA Master',
    duration: '1 Semester + Tryout Ruanguji',
    normalPrice: 1202000,
    price: 589000,
    discountLabel: 'Hemat 51%',
    badge: 'Rekomendasi',
    summary: 'Paket lengkap buat kejar nilai rapor sekaligus latihan ujian.',
    features: [
      'Semua akses video ADAPTO & bank soal SMA',
      'Kuota Tryout Premium Ruanguji berkala',
      'Analisis kesiapan mapel sesuai Peta Minatmu',
    ],
  },
  {
    id: 'rb-bundling-tahun',
    name: 'ruangbelajar Master Bundling',
    tag: '1 Tahun + UTBK',
    duration: '1 Tahun Ajaran + TKA & UTBK-SNBT',
    normalPrice: 2500000,
    price: 1229000,
    discountLabel: 'Hemat 51%',
    badge: 'Paling Lengkap',
    summary: 'Akses penuh lintas rumpun IPA & IPS plus persiapan masuk kampus.',
    features: [
      'Akses penuh semua mapel IPA & IPS selama 1 tahun',
      'Drill Soal & Tryout Flexi persiapan UTBK-SNBT',
      'Rapor belajar & rekomendasi belajar personal',
    ],
  },
];

// Demo voucher codes for the simulated checkout.
export const VOUCHERS = {
  PETAMINAT10: { code: 'PETAMINAT10', percent: 10, label: 'Diskon 10% Peserta Tes Peta Minat' },
};

// Seed reviews summarized from published student stories on ruangguru.com.
export const SEED_REVIEWS = [
  {
    id: 'seed-celyn',
    name: 'Celyn',
    meta: 'Kelas X IPS · SMAN 1 Mojosari',
    track: 'ips',
    rating: 5,
    date: 'Pengguna ruangbelajar',
    text: 'Setiap pulang sekolah aku rutin buka aplikasi Ruangguru buat ngulang materi dan nyiapin pelajaran besok. Kalau mau ulangan, aku nonton video dan latihan soal ruangbelajar, dampaknya nilai ulanganku tinggi-tinggi.',
  },
  {
    id: 'seed-fauzan',
    name: 'Fauzan R. A.',
    meta: 'Siswa SMA · Pengguna ruangbelajar',
    track: 'ipa',
    rating: 5,
    date: 'Pengguna ruangbelajar',
    text: 'Videonya mudah dipahami, soal-soalnya membangun, dan tryoutnya relevan banget buat persiapan ujian. Fitur favoritku Drill Soal dan Tryout Flexi karena bisa dikerjain kapan aja.',
  },
  {
    id: 'seed-hanif',
    name: 'M. Hanif',
    meta: 'Alumni SMA · Mahasiswa Matematika UGM',
    track: 'ipa',
    rating: 5,
    date: 'Alumni ruangbelajar',
    text: 'Saat pakai ruangbelajar SMA, aku mulai benar-benar paham materi lewat video ADAPTO dan latihan soalnya. Setelah itu aku lanjut paket UTBK buat persiapan masuk kampus impian.',
  },
  {
    id: 'seed-syifa',
    name: 'Syifa S.',
    meta: 'Siswi SMA · Pengguna ruangbelajar',
    track: 'ips',
    rating: 5,
    date: 'Pengguna ruangbelajar',
    text: 'Sebelumnya aku sering kesulitan kalau materi di kelas kurang jelas. Di ruangbelajar semua diajarkan dari konsep dasarnya, jadi benar-benar paham dan lebih pede jawab pertanyaan guru di kelas.',
  },
  {
    id: 'seed-kadek',
    name: 'Ni Kadek Mas Ari Pratiwi',
    meta: 'SMAN 1 Kuta Selatan',
    track: 'ipa',
    rating: 4,
    date: 'Pengguna ruangbelajar',
    text: 'Selama berlangganan Ruangguru, saya dapat banyak manfaat. Jadi lebih semangat belajar karena videonya menarik dan tersedia soal serta pembahasannya.',
  },
];

// Kept for backward compatibility with older references; checkout now replaces the external promo link.
export const PROMO = { on: false, label: '', href: '' };
