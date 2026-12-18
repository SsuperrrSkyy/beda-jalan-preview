// User reviews section (1-5 star ratings + user submission stored locally in this browser).
import { SEED_REVIEWS } from './config.js?v=2c99297a89';

const STORAGE_KEY = 'bjst.reviews.v1';
const STAR_PATH = 'M12 2.6l2.9 5.9 6.5.95-4.7 4.58 1.11 6.47L12 17.44 6.19 20.5l1.11-6.47-4.7-4.58 6.5-.95L12 2.6z';
const CAPTIONS = {
  1: '1/5 · Kurang membantu',
  2: '2/5 · Cukup membantu',
  3: '3/5 · Lumayan oke',
  4: '4/5 · Bagus banget',
  5: '5/5 · Sangat membantu',
};
const TRACK_LABEL = { ipa: 'IPA', ips: 'IPS', dd: 'IPA & IPS' };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function starsMarkup(rating, size = 16) {
  const full = Math.round(rating);
  let html = '';
  for (let i = 1; i <= 5; i++) {
    html += `<svg class="rev-star${i <= full ? ' is-on' : ''}" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true"><path d="${STAR_PATH}"/></svg>`;
  }
  return html;
}

function initials(name) {
  const parts = String(name || '?').trim().split(/\s+/);
  return ((parts[0]?.[0] || '') + (parts[1]?.[0] || '')).toUpperCase() || '?';
}

export function initReviews() {
  const $ = (id) => document.getElementById(id);
  const listEl = $('revList');
  if (!listEl) return;

  const avgEl = $('revAvg');
  const avgStarsEl = $('revAvgStars');
  const countEl = $('revCount');
  const barsEl = $('revBars');
  const filtersEl = $('revFilters');
  const form = $('revForm');
  const toggleBtn = $('revToggleBtn');
  const toggleLabel = $('revToggleLabel');
  const closeBtn = $('revFormClose');
  const cancelBtn = $('revCancelBtn');
  const picker = $('starPicker');
  const starBtns = [...picker.querySelectorAll('.star-btn')];
  const captionEl = $('starCaption');
  const textEl = $('revText');
  const charEl = $('revChar');
  const msgEl = $('revMsg');
  const errEl = $('revFormErr');

  function setFormOpen(open, { focus = false } = {}) {
    form.hidden = !open;
    if (toggleBtn) toggleBtn.setAttribute('aria-expanded', String(open));
    if (toggleLabel) toggleLabel.textContent = open ? 'Tutup Form Ulasan' : 'Tulis Ulasanmu';
    if (errEl) { errEl.textContent = ''; errEl.className = 'rev-msg'; }
    if (open && focus) $('revName')?.focus({ preventScroll: true });
    if (!open && focus) toggleBtn?.focus({ preventScroll: true });
  }
  toggleBtn?.addEventListener('click', () => setFormOpen(form.hidden, { focus: true }));
  closeBtn?.addEventListener('click', () => setFormOpen(false, { focus: true }));
  cancelBtn?.addEventListener('click', () => setFormOpen(false, { focus: true }));

  let userReviews = [];
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    if (Array.isArray(saved)) {
      userReviews = saved.filter((r) => r && typeof r.name === 'string' && typeof r.text === 'string' && r.rating >= 1 && r.rating <= 5);
    }
  } catch { /* localStorage blocked */ }

  let selectedRating = 5;
  let hoverRating = 0;
  let activeFilter = 'all';

  const saveUserReviews = () => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(userReviews)); } catch { /* ignore */ }
  };
  const allReviews = () => [...userReviews, ...SEED_REVIEWS];

  function paintPicker() {
    const active = hoverRating || selectedRating;
    starBtns.forEach((btn) => {
      const n = +btn.dataset.star;
      btn.classList.toggle('is-lit', n <= active);
      btn.setAttribute('aria-pressed', String(n === selectedRating));
    });
    captionEl.textContent = CAPTIONS[active] || CAPTIONS[5];
  }

  function renderSummary(items) {
    const total = items.length;
    const sum = items.reduce((a, r) => a + r.rating, 0);
    const avg = total ? sum / total : 0;
    avgEl.textContent = avg.toFixed(1).replace('.', ',');
    avgStarsEl.innerHTML = starsMarkup(avg, 20);
    countEl.textContent = `${total} ulasan`;

    const counts = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    items.forEach((r) => { if (counts[r.rating] != null) counts[r.rating]++; });
    barsEl.innerHTML = [5, 4, 3, 2, 1].map((s) => {
      const pct = total ? Math.round((counts[s] / total) * 100) : 0;
      return `<li><span class="rev-bar-lbl">${s} ★</span><span class="rev-bar-track"><i style="width:${pct}%"></i></span><span class="rev-bar-num">${counts[s]}</span></li>`;
    }).join('');
  }

  function matchFilter(r) {
    if (activeFilter === 'all') return true;
    if (activeFilter === '5' || activeFilter === '4') return r.rating === +activeFilter;
    return r.track === activeFilter;
  }

  function renderList(items) {
    const shown = items.filter(matchFilter);
    if (!shown.length) {
      listEl.innerHTML = '<p class="rev-empty">Belum ada ulasan di filter ini. Jadilah yang pertama menulis ulasan di samping!</p>';
      return;
    }
    listEl.innerHTML = shown.map((r) => {
      const track = TRACK_LABEL[r.track] || 'SMA';
      const trackClass = r.track === 'ips' ? 'is-ips' : r.track === 'dd' ? 'is-dd' : 'is-ipa';
      const delBtn = r.own
        ? `<button type="button" class="rev-del" data-del="${esc(r.id)}" aria-label="Hapus ulasanmu">Hapus</button>`
        : '';
      return `
        <article class="rev-card${r.own ? ' is-own' : ''}">
          <header class="rev-card-head">
            <span class="rev-avatar ${trackClass}" aria-hidden="true">${esc(initials(r.name))}</span>
            <div class="rev-who">
              <strong>${esc(r.name)}${r.own ? ' <span class="rev-new">Ulasanmu</span>' : ''}</strong>
              <span>${esc(r.meta || 'Pengguna Ruangguru')}</span>
            </div>
            <span class="rev-track-badge ${trackClass}">${esc(track)}</span>
          </header>
          <div class="rev-card-rating" aria-label="Rating ${r.rating} dari 5 bintang">
            <span class="rev-stars">${starsMarkup(r.rating, 16)}</span>
            <span class="rev-rate-num">${r.rating}.0</span>
            <span class="rev-date">· ${esc(r.date || 'Baru saja')}</span>
          </div>
          <p class="rev-body">${esc(r.text)}</p>
          ${delBtn ? `<div class="rev-card-foot">${delBtn}</div>` : ''}
        </article>`;
    }).join('');
  }

  function renderAll() {
    const items = allReviews();
    renderSummary(items);
    renderList(items);
  }

  // ---- star picker interactions
  picker.addEventListener('mouseover', (e) => {
    const b = e.target.closest('.star-btn');
    if (!b) return;
    hoverRating = +b.dataset.star;
    paintPicker();
  });
  picker.addEventListener('mouseleave', () => { hoverRating = 0; paintPicker(); });
  picker.addEventListener('click', (e) => {
    const b = e.target.closest('.star-btn');
    if (!b) return;
    selectedRating = +b.dataset.star;
    hoverRating = 0;
    paintPicker();
  });
  picker.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      selectedRating = Math.min(5, selectedRating + 1);
      paintPicker();
      starBtns[selectedRating - 1].focus();
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      selectedRating = Math.max(1, selectedRating - 1);
      paintPicker();
      starBtns[selectedRating - 1].focus();
    }
  });

  // ---- char count
  const syncChar = () => { charEl.textContent = `${textEl.value.length}/280`; };
  textEl.addEventListener('input', syncChar);

  // ---- filters
  filtersEl.addEventListener('click', (e) => {
    const chip = e.target.closest('.rev-chip');
    if (!chip) return;
    activeFilter = chip.dataset.filter;
    filtersEl.querySelectorAll('.rev-chip').forEach((c) => c.setAttribute('aria-selected', String(c === chip)));
    renderList(allReviews());
  });

  // ---- delete own review
  listEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-del]');
    if (!btn) return;
    userReviews = userReviews.filter((r) => r.id !== btn.dataset.del);
    saveUserReviews();
    renderAll();
    msgEl.textContent = 'Ulasan dihapus.';
    msgEl.className = 'rev-msg';
  });

  // ---- submit review
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const name = String(fd.get('name') || '').trim();
    const meta = String(fd.get('meta') || '').trim();
    const track = String(fd.get('track') || 'ipa');
    const text = String(fd.get('text') || '').trim();

    if (name.length < 2) {
      if (errEl) { errEl.textContent = 'Isi nama panggilanmu dulu (minimal 2 huruf).'; errEl.className = 'rev-msg is-err'; }
      $('revName').focus();
      return;
    }
    if (text.length < 10) {
      if (errEl) { errEl.textContent = 'Tulis cerita singkat minimal 10 karakter, ya.'; errEl.className = 'rev-msg is-err'; }
      textEl.focus();
      return;
    }

    const nowLabel = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date());
    userReviews.unshift({
      id: 'usr-' + Date.now(),
      name,
      meta: meta || 'Siswa pengguna Ruangguru',
      track: track in TRACK_LABEL ? track : 'ipa',
      rating: selectedRating,
      date: `Baru saja · ${nowLabel}`,
      text,
      own: true,
    });
    saveUserReviews();

    activeFilter = 'all';
    filtersEl.querySelectorAll('.rev-chip').forEach((c) => c.setAttribute('aria-selected', String(c.dataset.filter === 'all')));
    renderAll();

    form.reset();
    selectedRating = 5;
    hoverRating = 0;
    paintPicker();
    syncChar();
    setFormOpen(false);
    msgEl.textContent = 'Terima kasih! Ulasanmu sudah tampil di daftar ulasan.';
    msgEl.className = 'rev-msg is-ok';
  });

  paintPicker();
  syncChar();
  renderAll();
}
