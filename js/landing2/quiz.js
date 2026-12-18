// The quiz on the desk sheet: kop (biodata) -> 10 questions, then the Peta Minat opens straight away as a normal page over
// the classroom (result-page.js). Under it the sheet switches to a short "done" page, stamped with the type, with a button
// back to the Peta Minat for when the reader closes it. Pages turn like paper.
// Answers live in memory and in sessionStorage for this tab (FR-08..FR-11, FR-13, FR-16). Biodata is never stored.
import { QUESTIONS, TYPES, BOTH, STRENGTHS, PROFESI, scoreType, scoreProfile, professions } from './quiz-data.js?v=890a5b553b';
import { createPageTurn } from './page-turn.js?v=890a5b553b';
import { recordBiodata, recordCompleted, resetSubmission } from './submissions.js?v=890a5b553b';

const N = QUESTIONS.length;
const KEY = 'bjst.quiz.v1';
const LETTERS = ['A', 'B', 'C'];
const ICON_KOP = '<path d="M13 3h4l4 4v13H9v-5m8-12v4h4M13 11h5M13 15h5M10 12H3m0 0 3-3m-3 3 3 3"/>';
const ICON_PREV = '<path d="M20 12H5m0 0 5-5m-5 5 5 5"/>';
const ICON_NEXT = '<path d="M4 12h15m0 0-5-5m5 5-5 5"/>';
const ICON_DONE = '<path d="M9 4 4 6v14l5-2 6 2 5-2V4l-5 2-6-2Zm0 0v14m6-12v14"/>';
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const shuffledPair = () => (Math.random() < 0.5 ? ['st', 'sh'] : ['sh', 'st']);

export function createQuiz({ sheet, paper, result, reduced = false }) {
  const $ = (id) => document.getElementById(id);
  const page1 = $('page1'), page2 = $('page2'), page3 = $('page3');
  const kopForm = $('kopForm'), qOpts = $('qOpts'), qTitle = $('qTitle'), qIntro = $('qIntro');
  const qNext = $('qNext'), qNextLabel = $('qNextLabel');
  const pages = { kop: page1, q: page2, result: page3 };
  const titles = { kop: $('sheetTitle'), q: qTitle, result: $('rTitle') };
  const pt = createPageTurn(sheet, { reduced });
  const INTRO = qIntro.textContent;
  const dbg = new URLSearchParams(location.search);
  const TURN = { dur: +dbg.get('turn') || 760, hold: dbg.has('turnhold') ? +dbg.get('turnhold') : null };   // review aids: ?turn=3000, ?turnhold=0.4

  // ---- state
  let view = 'kop', idx = 0, answers = Array(N).fill(null), order = Array.from({ length: N }, shuffledPair);
  try {
    const s = JSON.parse(sessionStorage.getItem(KEY) || 'null');
    if (s && Array.isArray(s.answers) && s.answers.length === N && Array.isArray(s.order) && s.order.length === N) ({ answers, order } = s);
  } catch { /* storage blocked: memory only */ }
  const save = () => { try { sessionStorage.setItem(KEY, JSON.stringify({ answers, order })); } catch { /* ignore */ } };

  // ---- the stack under the top sheet thins as the test goes on (kop + 10 questions + the Peta Minat sheet)
  function setStack() {
    const left = view === 'kop' ? N + 1 : view === 'q' ? N - idx : 0;
    const s = ['0 1px 1px #38270e40'];
    const layers = Math.min(left, 4);
    for (let k = 1; k <= layers; k++) {
      const i = (left * k) / layers;
      s.push(`${(i * 0.3).toFixed(2)}px ${(i * 0.46).toFixed(2)}px 0 ${k % 2 ? '#ece6d6' : '#cbc1ab'}`);
    }
    s.push(`${(left * 0.3 + 0.6).toFixed(2)}px ${(left * 0.46 + 1.6).toFixed(2)}px 3px #38270e38`);
    sheet.style.boxShadow = s.join(',');
  }

  function syncNext(i) {
    const has = !!answers[i];
    const last = i === N - 1;
    qNext.disabled = !has;
    qNextLabel.textContent = last ? 'Lihat Peta Minat' : 'Soal selanjutnya';
    qNext.querySelector('svg').innerHTML = last ? ICON_DONE : ICON_NEXT;
    qIntro.textContent = has
      ? (last ? 'Jawaban ditandai. Tekan Lihat Peta Minat, atau pilih jawaban lain.' : 'Jawaban ditandai. Tekan Soal selanjutnya, atau pilih jawaban lain.')
      : INTRO;
    page2.classList.toggle('answered', has);
  }

  // ---- question page
  function renderQuestion(i) {
    const item = QUESTIONS[i], ans = answers[i];
    $('qCount').textContent = `Soal ${i + 1} dari ${N}`;
    qTitle.innerHTML = `<span class="paper-number" aria-hidden="true">${i + 1}.</span> ${esc(item.q)}`;
    const opts = [...order[i], 'dd'];
    qOpts.innerHTML = opts.map((v, k) => `
      <label class="opt">
        <input type="radio" name="q" value="${v}"${ans === v ? ' checked' : ''}>
        <span class="opt-box">
          <span class="opt-letter" aria-hidden="true">${LETTERS[k]}.<svg class="pencil-x" viewBox="0 0 30 30" aria-hidden="true" focusable="false"><path pathLength="1" d="M5 4 Q12 11 25 25"/><path pathLength="1" d="M24 4 Q17 10 5 26"/></svg></span>
          <span class="opt-text">${esc(v === 'dd' ? BOTH : item[v])}</span>
        </span>
      </label>`).join('');
    $('qBackLabel').textContent = i === 0 ? 'Kembali ke biodata' : 'Soal sebelumnya';
    $('qBack').querySelector('svg').innerHTML = i === 0 ? ICON_KOP : ICON_PREV;
    syncNext(i);
  }

  // ---- the "done" page: the type stamped on the sheet, and the way back to the Peta Minat page
  const nick = () => (new FormData(kopForm).get('nama') || '').trim();
  function renderDone() {
    const type = scoreType(answers), name = nick();
    $('rType').textContent = TYPES[type].name;
    $('rStamp').dataset.type = type;
    page3.dataset.type = type;
    $('rDoneLead').textContent = name ? `Peta Minatmu sudah jadi, ${name}.` : 'Peta Minatmu sudah jadi.';
  }
  function readBiodata() {
    const data = new FormData(kopForm);
    return {
      nama: (data.get('nama') || '').trim(),
      kelas: (data.get('kelas') || '').trim(),
      email: (data.get('email') || '').trim(),
      telepon: (data.get('telepon') || '').trim(),
    };
  }
  function openResult(opts) {
    result.open({ answers, ...readBiodata() }, opts);
  }
  // all ten answered: the Peta Minat comes up at once (owner, 10 Dec 2026), the sheet quietly turns to its "done" page
  function finish() {
    const type = scoreType(answers);
    const prof = scoreProfile(answers, type);
    const ipaPct = Math.round(prof.st * 100);
    const topStrengths = prof.top.map((i) => STRENGTHS[i].name);
    const profIds = professions(type, prof.values);
    const topProf = PROFESI[profIds[0]]?.name || '';
    recordCompleted({
      ...readBiodata(),
      answers,
      type,
      typeName: TYPES[type].name,
      ipaPct,
      ipsPct: 100 - ipaPct,
      topStrengths,
      profesi: topProf,
    });
    setView('result', N - 1);
    page3.classList.add('stamped');
    openResult({ from: $('rOpen') });
  }

  // ---- a page longer than the sheet fades out at the bottom edge until it is scrolled to the end
  const edge = (p = pages[view]) => {
    if (!p || p.hidden) return;
    p.classList.toggle('more', p.scrollHeight - p.clientHeight - p.scrollTop > 6);
  };
  for (const p of Object.values(pages)) p.addEventListener('scroll', () => edge(p), { passive: true });
  let edgeRaf = 0;
  new ResizeObserver(() => {
    if (pt.busy || edgeRaf || sheet.closest('[hidden]')) return;
    edgeRaf = requestAnimationFrame(() => { edgeRaf = 0; if (!pt.busy && !sheet.closest('[hidden]')) edge(); });
  }).observe(sheet);

  // ---- page switching
  function setView(v, i = idx, { skipEdge = false } = {}) {
    view = v; idx = i;
    if (v === 'q') renderQuestion(i);
    if (v === 'result') renderDone();
    if (v !== 'result') page3.classList.remove('stamped');
    paper.showPage(pages[v], titles[v]);
    setStack();
    if (!skipEdge) edge();
  }
  const focusTitle = () => titles[view].focus({ preventScroll: true });
  async function go(v, i, dir) {
    const ok = await pt.turn(() => { setView(v, i, { skipEdge: true }); focusTitle(); }, dir, TURN);
    if (ok) requestAnimationFrame(() => edge());
    return ok;
  }
  const firstOpen = () => { const k = answers.findIndex((a) => !a); return k < 0 ? N : k; };

  async function next() {
    if (pt.busy || !answers[idx]) return;
    if (idx < N - 1) { await go('q', idx + 1, 1); return; }
    if (firstOpen() >= N) finish();
    else go('q', firstOpen(), -1);                                            // an earlier question is still open
  }

  // ---- events
  kopForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (pt.busy) return;
    if (document.activeElement && typeof document.activeElement.blur === 'function') document.activeElement.blur();
    scrollTo({ top: 0, behavior: 'instant' });
    recordBiodata(readBiodata());
    const k = firstOpen();
    if (k >= N) finish();
    else go('q', k, 1);
  });
  $('qBack').addEventListener('click', () => {
    if (pt.busy) return;
    if (idx === 0) go('kop', 0, -1); else go('q', idx - 1, -1);
  });
  qNext.addEventListener('click', () => {
    if (!answers[idx]) { qIntro.textContent = 'Pilih salah satu jawaban dulu sebelum lanjut, ya.'; return; }
    next();
  });
  qOpts.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && answers[idx]) { e.preventDefault(); next(); }
  });
  qOpts.addEventListener('change', (e) => {
    const input = e.target.closest('input[type="radio"]');
    if (!input || pt.busy) return;
    answers[idx] = input.value; save();
    syncNext(idx);
    if (firstOpen() >= N) result.preload(answers);                             // the last one: fetch the Peta Minat's picture now
  });
  $('qForm').addEventListener('submit', (e) => { e.preventDefault(); if (answers[idx]) next(); });

  function retry() {
    if (pt.busy) return;
    resetSubmission();
    answers = Array(N).fill(null); order = Array.from({ length: N }, shuffledPair); save();
    go('kop', 0, 1);                                                           // a fresh sheet; the biodata stays filled in
  }
  $('rRetry').addEventListener('click', retry);
  $('rOpen').addEventListener('click', () => openResult({ from: $('rOpen') }));

  setView('kop', 0);

  return {
    // the sheet was just laid on the desk: show the page the reader left
    opened() { paper.showPage(pages[view], titles[view]); setStack(); focusTitle(); requestAnimationFrame(() => edge()); },
    get page() { return pages[view]; },
    retry,
    // debug: ?state=q5 / ?state=result&type=st|sh|dd
    debug(v, arg) {
      if (v === 'q') setView('q', Math.max(0, Math.min(N - 1, arg | 0)));
      if (v === 'result') {
        const ty = ['st', 'sh', 'dd'].includes(arg) ? arg : 'dd';
        const mix = ['a', 'a', 'b', 'a', 'a', 'dd', 'a', 'a', 'b', 'a'];   // 7 of one side, 2 of the other, 1 "Dua-duanya seru"
        answers = ty === 'dd' ? QUESTIONS.map((_, i) => (i % 2 ? 'st' : 'sh'))
          : mix.map((m) => (m === 'dd' ? 'dd' : m === 'a' ? ty : ty === 'st' ? 'sh' : 'st'));
        if (!kopForm.elements.nama.value) {
          kopForm.elements.nama.value = 'Dinda';
          kopForm.elements.kelas.value = '9B, SMP 1';
          kopForm.elements.email.value = 'dinda@contoh.id';
        }
        setView('result', N - 1); page3.classList.add('stamped');
        focusTitle();
        openResult({ instant: true, from: $('rOpen') });
        return;
      }
      focusTitle();
    },
  };
}
