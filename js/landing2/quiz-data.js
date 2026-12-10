// Quiz copy, from docs/CONTENT.md §9 (questions) and §10 (Peta Minat). Change the wording there first, then here.
// st = leans Sains-Teknologi, sh = leans Sosial-Humaniora, dd = "Dua-duanya seru" (scores nothing for the type).
// w: the strengths each answer feeds for the Hexagon Kekuatanmu, [1 point, half a point] (see STRENGTHS below).
export const BOTH = 'Dua-duanya seru';

export const QUESTIONS = [
  { q: 'Lagi scroll video, kamu paling sering berhenti di…', st: 'Video cara sesuatu dibuat atau bekerja', sh: 'Video cerita hidup orang atau budaya tempat lain' , w: { st: ['eksperimen', 'rancang'], sh: ['wawasan', 'empati'] } },
  { q: 'Di kerja kelompok, bagian yang paling kamu nikmati…', st: 'Ngitung, nyusun data, atau bikin alat', sh: 'Wawancara, nulis, atau presentasi' , w: { st: ['logika', 'rancang'], sh: ['komunikasi', 'wawasan'] } },
  { q: 'Ada berita viral. Kamu paling penasaran…', st: 'Fakta ilmiahnya, bener nggak sih?', sh: 'Kenapa orang ramai membicarakannya' , w: { st: ['eksperimen', 'logika'], sh: ['wawasan', 'komunikasi'] } },
  { q: 'Tugas yang bikin kamu lupa waktu…', st: 'Soal yang punya satu jawaban pasti', sh: 'Diskusi yang jawabannya bisa beda-beda' , w: { st: ['logika', 'eksperimen'], sh: ['komunikasi', 'wawasan'] } },
  { q: 'Kalau bikin konten, topikmu…', st: 'Eksperimen, teknologi, fakta sains', sh: 'Sejarah, budaya, isu sosial, review buku atau film' , w: { st: ['eksperimen', 'rancang'], sh: ['wawasan', 'komunikasi'] } },
  { q: 'Liburan ke kota baru, yang paling menarik…', st: 'Bangunan, alam, dan cara kerja transportasinya', sh: 'Kebiasaan warga, bahasa, dan sejarah tempatnya' , w: { st: ['eksperimen', 'rancang'], sh: ['wawasan', 'empati'] } },
  { q: 'Temanmu curhat soal masalah. Kamu biasanya…', st: 'Bantu urai masalahnya langkah demi langkah', sh: 'Dengerin dulu dan pahami perasaannya' , w: { st: ['rancang', 'logika'], sh: ['empati', 'komunikasi'] } },
  { q: 'Proyek sekolah bebas, kamu pilih…', st: 'Bikin alat atau eksperimen sederhana', sh: 'Bikin survei atau liputan tentang lingkungan sekitar' , w: { st: ['rancang', 'eksperimen'], sh: ['komunikasi', 'wawasan'] } },
  { q: 'Game atau aplikasi paling seru buatmu…', st: 'Yang menantang logika dan strategi', sh: 'Yang ceritanya kuat dan karakternya hidup' , w: { st: ['logika', 'rancang'], sh: ['empati', 'wawasan'] } },
  { q: 'Kamu paling bangga waktu…', st: 'Berhasil memecahkan masalah yang susah', sh: 'Berhasil meyakinkan atau membantu orang lain' , w: { st: ['rancang', 'logika'], sh: ['empati', 'komunikasi'] } },
];

export const REMINDER = 'Ini panduan awal, bukan penentu mutlak. Minatmu bisa berkembang.';

export const TYPES = {
  st: {
    name: 'Cara Kerja',
    core: 'Kamu penasaran gimana dunia bekerja, dan senang membuktikannya sendiri.',
    subjects: ['Matematika', 'Fisika', 'Kimia', 'Biologi', 'Informatika'],
    jobs: ['Dokter', 'Insinyur', 'Programmer', 'Peneliti', 'Analis data'],
    next: 'Coba materi dan latihan soal Sains-Teknologi di Ruangguru.',
  },
  sh: {
    name: 'Manusia',
    core: 'Kamu penasaran sama manusia: apa yang mereka pikirkan, rasakan, dan perjuangkan.',
    subjects: ['Ekonomi', 'Sosiologi', 'Geografi', 'Sejarah', 'Bahasa'],
    jobs: ['Diplomat', 'Jurnalis', 'Psikolog', 'Pengacara', 'Guru'],
    next: 'Coba materi dan latihan soal Sosial-Humaniora di Ruangguru.',
  },
  dd: {
    name: 'Dua Dunia',
    core: 'Kamu nggak mau dikotak-kotakkan, dan itu justru kekuatanmu.',
    subjects: ['Matematika', 'Biologi', 'Informatika', 'Ekonomi', 'Sosiologi'],
    jobs: ['Desainer produk', 'Perencana kota', 'Ahli kebijakan kesehatan', 'Ekonom', 'Jurnalis sains'],
    next: 'Coba materi dari dua rumpun, lihat mana yang paling bikin semangat.',
  },
};

// FR-11: count st and sh; |st - sh| <= 2 -> dd, otherwise the higher one. "Dua-duanya seru" adds nothing.
export function scoreType(answers) {
  const st = answers.filter((a) => a === 'st').length, sh = answers.filter((a) => a === 'sh').length;
  if (Math.abs(st - sh) <= 2) return 'dd';
  return st > sh ? 'st' : 'sh';
}


// Hexagon Kekuatanmu (CONTENT.md §10): six strengths, the sides alternating around the hexagon from the top, clockwise,
// so a Sains-Teknologi lean draws one triangle, a Sosial-Humaniora lean the other, and a balance fills the hexagon.
export const STRENGTHS = [
  { id: 'logika', side: 'st', name: 'Logika & Angka', desc: 'Kamu nyaman dengan pola, hitungan, dan jawaban yang bisa dibuktikan.' },
  { id: 'komunikasi', side: 'sh', name: 'Komunikasi', desc: 'Kamu senang menyampaikan ide lewat tulisan, obrolan, atau presentasi.' },
  { id: 'eksperimen', side: 'st', name: 'Eksperimen', desc: 'Kamu ingin tahu cara kerja sesuatu dan senang mengujinya sendiri.' },
  { id: 'empati', side: 'sh', name: 'Empati', desc: 'Kamu peka sama perasaan orang dan senang membantu.' },
  { id: 'rancang', side: 'st', name: 'Merancang Solusi', desc: 'Kamu suka mengurai masalah, lalu menyusun cara menyelesaikannya.' },
  { id: 'wawasan', side: 'sh', name: 'Wawasan Sosial', desc: 'Kamu penasaran kenapa orang, budaya, dan tempat bisa seperti sekarang.' },
];

// Lean and hexagon. Nothing here is a grade: the shape only shows where the answers point.
//   values: per strength 0..1 = points / most points possible; "Dua-duanya seru" gives half of both sides' points.
//   top: the three strengths that stand out (ties go to the type's own side, then the order above).
//   st: share of answers leaning Sains-Teknologi, 0..1 ("Dua-duanya seru" counts half for each side).
export function scoreProfile(answers, type = scoreType(answers)) {
  const got = {}, max = {};
  for (const s of STRENGTHS) got[s.id] = max[s.id] = 0;
  QUESTIONS.forEach((item, i) => {
    for (const side of ['st', 'sh']) {
      const [a, b] = item.w[side], k = answers[i] === side ? 1 : answers[i] === 'dd' ? 0.5 : 0;
      max[a] += 1; max[b] += 0.5; got[a] += k; got[b] += 0.5 * k;
    }
  });
  const values = STRENGTHS.map((s) => got[s.id] / max[s.id]);
  const rank = (i) => values[i] + (STRENGTHS[i].side === type ? 1e-3 : 0) - i * 1e-5;
  const top = STRENGTHS.map((_, i) => i).sort((p, q) => rank(q) - rank(p)).slice(0, 3);
  const n = answers.length, st = answers.filter((a) => a === 'st').length + 0.5 * answers.filter((a) => a === 'dd').length;
  return { values, top, st: n ? st / n : 0.5 };
}

// What the lean reads like, in words (sheet and Story image).
export const LEAN = { st: 'Sains-Teknologi', sh: 'Sosial-Humaniora' };

// The chibi on the Peta Minat photo dresses as a profession from the type's "5 contoh profesi" (CONTENT.md §10).
// Each strength points to one of them; the strengths that stand out decide which ones the reader can pick.
// look: what the figure wears and holds; set: the room behind it (3d/chibi_sets.py). Both for the alt text.
export const PROFESI = {
  programmer: { name: 'Programmer', look: 'headphone di leher, memegang laptop berisi kode', set: 'ruang kerja malam dengan dua monitor berisi kode dan jendela kota' },
  peneliti: { name: 'Peneliti', look: 'jas lab dan kacamata pelindung, memegang labu kaca berisi cairan tosca', set: 'laboratorium dengan mikroskop, labu kaca, dan poster tabel periodik' },
  insinyur: { name: 'Insinyur', look: 'helm proyek dan rompi oranye, memegang gulungan cetak biru', set: 'lokasi proyek saat senja dengan crane, rangka baja, dan kerucut lalu lintas' },
  jurnalis: { name: 'Jurnalis', look: 'kartu pers di leher, memegang mikrofon', set: 'studio berita dengan layar peta dunia dan kamera' },
  psikolog: { name: 'Psikolog', look: 'kardigan hijau, memegang papan klip bergambar hati', set: 'ruang konseling yang hangat dengan kursi, lampu berdiri, dan tanaman' },
  diplomat: { name: 'Diplomat', look: 'jas biru tua dengan pin bendera, memegang globe', set: 'ruang sidang dengan deretan bendera, lambang, dan podium' },
  ekonom: { name: 'Ekonom', look: 'jas merah marun, memegang tablet berisi grafik', set: 'kantor dengan jendela kota senja dan layar grafik' },
  'jurnalis-sains': { name: 'Jurnalis sains', look: 'jas lab dan kartu pers, memegang mikrofon bergambar atom', set: 'studio bertema luar angkasa dengan planet, teleskop, dan model atom' },
  'desainer-produk': { name: 'Desainer produk', look: 'baret, memegang buku sketsa dan pensil', set: 'studio desain dengan papan ide, papan alat, dan meja kerja' },
  'perencana-kota': { name: 'Perencana kota', look: 'rompi hijau, memegang maket kota mini', set: 'kantor dengan peta kota, jendela, dan maket gedung' },
  'ahli-kebijakan-kesehatan': { name: 'Ahli kebijakan kesehatan', look: 'jas biru muda dan kartu pengenal, memegang papan klip bertanda palang', set: 'kantor dengan poster kesehatan, lemari arsip, dan kotak P3K' },
};
const PROFESI_OF = {
  st: { logika: 'programmer', eksperimen: 'peneliti', rancang: 'insinyur' },
  sh: { komunikasi: 'jurnalis', empati: 'psikolog', wawasan: 'diplomat' },
  dd: { logika: 'ekonom', eksperimen: 'jurnalis-sains', rancang: 'desainer-produk',
        komunikasi: 'jurnalis-sains', empati: 'ahli-kebijakan-kesehatan', wawasan: 'perencana-kota' },
};
// Up to three profession ids, the one behind the strongest strength first (ties keep the STRENGTHS order).
export function professions(type, values) {
  const map = PROFESI_OF[type] || PROFESI_OF.dd, out = [];
  STRENGTHS.map((s, i) => i).filter((i) => STRENGTHS[i].id in map)
    .sort((p, q) => values[q] - values[p] || p - q)
    .forEach((i) => { const id = map[STRENGTHS[i].id]; if (!out.includes(id)) out.push(id); });
  return out.slice(0, 3);
}
