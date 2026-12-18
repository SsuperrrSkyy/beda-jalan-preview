// Peta Minat (DEC-30, DEC-31). It opens straight after the last question, full screen over the classroom, laid out like
// the Instagram Story (story-image.js): the type's name over the chibi, a name plate at its feet, the hexagon on a glass
// card, all over a 3D room of the profession (3d/build_chibi.py --scene --frame wide|tall). The first screen is placed
// around where the figures stand in that render, so the hexagon is on it without scrolling at any window size.
// Everything is computed here from the answers. The biodata (nickname, class) is shown but never stored or sent.
import { TYPES, REMINDER, STRENGTHS, LEAN, PROFESI, scoreType, scoreProfile, professions } from './quiz-data.js?v=2c99297a89';
import { SHARE_UTM, PROMO, PACKAGES } from './config.js?v=2c99297a89';
import { formatRupiah } from './checkout.js?v=2c99297a89';
import { hexGlassSVG, ICONS } from './hexagon.js?v=2c99297a89';
import { renderStory, preloadStory } from './story-image.js?v=2c99297a89';

// the photo: a chibi in the outfit and the room of a profession that fits the result (not personal data; this tab only)
const AVATAR_KEY = 'bjst.avatar', PROF_KEY = 'bjst.profesi';
const AVATARS = {   // who is on the photo, as the start of its description
  berdua: 'Dua chibi 3D, siswa dan siswi SMA berseragam putih abu-abu,',
  cowok: 'Chibi 3D siswa SMA berseragam putih abu-abu',
  cewek: 'Chibi 3D siswi SMA berkacamata, berseragam putih abu-abu,',
};
const WHO = { berdua: 'Berdua', cowok: 'Cowok', cewek: 'Cewek' };
// where the figures stand in the renders, as fractions of the picture: top of the hair, feet, and the width of the pair
// or of one with what it holds (3d/build_chibi.py FRAMES: change both together)
const BANDS = {
  wide: { aspect: 2, top: 0.295, feet: 0.718, width: { berdua: 0.27, cowok: 0.16, cewek: 0.16 } },   // top: the hard hat
  tall: { aspect: 9 / 16, top: 0.228, feet: 0.536, width: { berdua: 0.7, cowok: 0.38, cewek: 0.38 } },
};
const DIR = 'assets/img/result/';                                    // tools/result_assets.py scene
const sceneSrc = (frame, prof, who, hi) => (frame === 'tall' ? `${DIR}scene-tall-${prof}-${who}.webp`
  : `${DIR}scene-wide-${hi ? 2880 : 1920}-${prof}-${who}.webp`);
const thumbSrc = (prof, who) => `${DIR}thumb-${prof}-${who}.webp`;
const SUBJECT_SIDE = { Matematika: 'st', Fisika: 'st', Kimia: 'st', Biologi: 'st', Informatika: 'st',
  Ekonomi: 'sh', Sosiologi: 'sh', Geografi: 'sh', Sejarah: 'sh', Bahasa: 'sh' };
const JOB_ID = Object.fromEntries(Object.entries(PROFESI).map(([id, p]) => [p.name, id]));
const RANK = ['Paling menonjol', 'Kedua', 'Ketiga'];
const HASH = '#peta-minat';   // Back closes the page; nothing personal ever goes in the URL
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
// desktops, smaller landscape screens, phones and portrait tablets (a desktop too narrow for its columns falls back to split)
const modeFor = (W, H) => (W >= 1100 && W / H >= 1.25 ? 'wide' : W >= 760 && W / H >= 1.1 ? 'split' : 'poster');
const frameFor = (W, H) => (modeFor(W, H) === 'poster' ? 'tall' : 'wide');
const hiResFor = (W, H) => Math.max(W, 2 * H) * (window.devicePixelRatio || 1) > 2100;   // the wide picture's width on screen

export function createResultPage({ reduced = false, onOpen = () => {}, onClose = () => {}, onRetry = () => {}, onBack = () => {}, onCheckout = () => {} } = {}) {
  const $ = (id) => document.getElementById(id);
  const root = $('hasil'), stage = $('hStage'), bar = root.querySelector('.h-bar'), titleBox = root.querySelector('.h-titleblock');
  const card = root.querySelector('.h-hexcard'), dock = $('hDock'), dockLow = $('hDockLow'), aside = $('hAside');
  const shots = [...root.querySelectorAll('.h-scene-img')], backdropBox = root.querySelector('.h-backdrop');
  const backdropCv = root.querySelector('.h-backdrop-cv'), blur = root.querySelector('.h-backdrop img');
  const sections = [...root.querySelectorAll('.h-sec')];
  let isOpen = false, busy = false, pushed = false, returnTo = null, madeInert = [], openTimer = 0, leanTimer = 0;
  let answers = [], nama = '', kelas = '', email = '', telepon = '', type = 'dd', prof = null, profOpts = [], avatar = 'berdua', profId = '', lean = 50;
  let selectedPkgId = 'rb-master-to', lastOrder = null;
  let geo = { mode: '', frame: '', ft: 0 }, hiRes = false, lastLayoutW = 0;
  try {
    const a = sessionStorage.getItem(AVATAR_KEY); if (a in AVATARS) avatar = a;
    profId = sessionStorage.getItem(PROF_KEY) || '';
  } catch { /* storage blocked */ }
  if (location.hash === HASH) history.replaceState(history.state, '', location.pathname + location.search);   // a reload: the page starts closed

  // ---- the room: two pictures, the new one fades in over the old once it is decoded; a pre-blurred tiny canvas behind the rest
  function paintBackdrop(imgEl) {
    if (!backdropCv || !imgEl.naturalWidth) return false;
    try {
      const iw = imgEl.naturalWidth, ih = imgEl.naturalHeight;
      const outW = iw >= ih ? 160 : 96;
      const outH = Math.max(16, Math.round((outW * ih) / iw));
      // 3-step mipmap downscale + smooth upscale reproduces blur(30px) with zero live CSS filter cost (<120 KB VRAM)
      const temps = [];
      let src = imgEl, sw = iw, sh = ih;
      for (let k = 0; k < 3; k++) {
        const c = document.createElement('canvas');
        c.width = Math.max(10, Math.round(outW / Math.pow(2, k + 1)));
        c.height = Math.max(10, Math.round(outH / Math.pow(2, k + 1)));
        const g = c.getContext('2d');
        g.imageSmoothingEnabled = true;
        g.imageSmoothingQuality = 'high';
        g.drawImage(src, 0, 0, sw, sh, 0, 0, c.width, c.height);
        temps.push(c);
        src = c; sw = c.width; sh = c.height;
      }
      for (let k = temps.length - 2; k >= 0; k--) {
        const c = temps[k], g = c.getContext('2d');
        g.imageSmoothingEnabled = true;
        g.imageSmoothingQuality = 'high';
        g.drawImage(temps[k + 1], 0, 0, c.width, c.height);
      }
      backdropCv.width = outW;
      backdropCv.height = outH;
      const ctx = backdropCv.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(temps[0], 0, 0, outW, outH);
      for (const c of temps) { c.width = 0; c.height = 0; }
      backdropBox?.classList.add('has-cv');
      return true;
    } catch {
      return false;
    }
  }
  let front = 0, want = '';
  function setScene(src) {
    want = src;
    if (shots[front].getAttribute('src') === src) return;
    const pre = new Image();
    pre.src = src;
    const done = () => {
      if (want !== src) return;
      const next = shots[1 - front];
      next.src = src;
      next.classList.add('on');
      shots[front].classList.remove('on');
      front = 1 - front;
      if (!paintBackdrop(pre)) {
        backdropBox?.classList.remove('has-cv');
        blur.src = src;
      }
      root.style.setProperty('--scene', `url("${src}")`);
    };
    pre.decode().then(done, () => { if (pre.naturalWidth) done(); });            // a failed download keeps the room already shown
  }
  const updateScene = () => { if (geo.frame && profId) setScene(sceneSrc(geo.frame, profId, avatar, hiRes)); };
  function showPhoto() {
    const p = PROFESI[profId];
    updateScene();
    $('hFigAlt').textContent = `Foto: ${AVATARS[avatar]} versi ${p.name}: ${p.look}, di ${p.set}.`;
    $('hPlateName').textContent = nama || 'Kamu';
    $('hPlateProf').textContent = p.name;
    for (const r of dock.querySelectorAll('input')) r.checked = r.value === (r.name === 'avatar' ? avatar : profId);
    for (const t of $('hWhoIn').querySelectorAll('img')) t.src = thumbSrc(profId, t.dataset.who);
    for (const t of $('hProfIn').querySelectorAll('img')) t.src = thumbSrc(t.dataset.prof, avatar);
    renderJobs();
  }
  function renderJobs() {
    $('hJobs').innerHTML = TYPES[type].jobs.map((name) => {
      const id = JOB_ID[name], pick = id && profOpts.includes(id);
      const tail = !pick ? '' : id === profId ? '<span class="h-now">Di fotomu</span>'
        : `<button type="button" class="h-see" data-prof="${id}" aria-label="Lihat versi ${esc(name)} di foto">Lihat versimu</button>`;
      return `<li><span class="h-name">${esc(name)}</span>${tail}</li>`;
    }).join('');
  }
  function pick(next) {
    const was = avatar;
    if (next.avatar in AVATARS) avatar = next.avatar;
    if (profOpts.includes(next.prof)) profId = next.prof;
    try { sessionStorage.setItem(AVATAR_KEY, avatar); sessionStorage.setItem(PROF_KEY, profId); } catch { /* ignore */ }
    showPhoto();
    if (avatar !== was) layout();                                   // one figure is narrower than two
    preloadStory(avatar, profId);
    if (storyWanted) makeStory().catch(() => {});
  }

  // ---- everything that comes from the answers
  function compute(list) {
    answers = list.slice();
    type = scoreType(answers);
    prof = scoreProfile(answers, type);
    profOpts = professions(type, prof.values);
    if (!profOpts.includes(profId)) profId = profOpts[0];
  }
  function render() {
    const t = TYPES[type];
    root.dataset.type = type;
    $('hWho').textContent = nama ? `Peta Minat ${nama}` : 'Peta Minatmu';
    $('hBarTitle').textContent = `Penjelajah ${t.name}`;
    $('hType').textContent = t.name;
    lean = Math.round(prof.st * 100);
    $('hLeanSt').textContent = `IPA ${lean}%`;
    $('hLeanSh').textContent = `${100 - lean}% IPS`;
    $('hLeanSr').textContent = `Arah minatmu: ${LEAN.st} (IPA) ${lean}%, ${LEAN.sh} (IPS) ${100 - lean}%.`;
    const date = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date());
    const intro = `<p class="h-meta">${esc([kelas, date].filter(Boolean).join(' · '))}</p><p class="h-core">${esc(t.core)}</p>`;
    const top = prof.top.map((i) => STRENGTHS[i]);
    $('hIntroA').innerHTML = `${intro}<p class="h-mini-cap">3 yang paling menonjol</p><ol class="h-mini">${top.map((s, k) => `<li class="is-${s.side}">`
      + `<span class="h-mini-ic" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false"><path d="${ICONS[s.id]}"/></svg><b>${k + 1}</b></span>${esc(s.name)}</li>`).join('')}</ol>`;
    $('hIntroB').innerHTML = intro;
    // faces: who is on the photo, and in which profession (radio groups: arrow keys move inside each)
    const face = (name, value, label, data) => `<label class="h-face" title="${esc(label)}"><input type="radio" name="${name}" value="${value}">`
      + `<img alt="" width="42" height="42" decoding="async" ${data}><span class="h-face-name">${esc(label)}</span></label>`;
    $('hWhoIn').innerHTML = Object.keys(AVATARS).map((w) => face('avatar', w, WHO[w], `data-who="${w}"`)).join('');
    $('hProfIn').innerHTML = profOpts.map((id) => face('profesi', id, PROFESI[id].name, `data-prof="${id}"`)).join('');
    $('hHex').innerHTML = hexGlassSVG(prof.values, prof.top, { id: 'hg', title: `Hexagon kekuatanmu. Paling menonjol: ${top.map((s) => s.name).join(', ')}.` });
    hexAr = 0; hexMode = '';
    $('hTop').innerHTML = top.map((s, k) => `<li class="is-${s.side}"><span class="h-top-n" aria-hidden="true">0${k + 1}</span>`
      + `<span class="h-top-icon" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false"><path d="${ICONS[s.id]}"/></svg></span>`
      + `<div><span class="h-top-rank">${RANK[k]}</span><b>${esc(s.name)}</b><p>${esc(s.desc)}</p></div></li>`).join('');
    // the rumpun of each subject: a coloured dot, named only when the list mixes both (Dua Dunia)
    const mixed = new Set(t.subjects.map((s) => SUBJECT_SIDE[s])).size > 1;
    $('hSubjects').innerHTML = t.subjects.map((s) => `<li><span class="h-name">${esc(s)}</span>`
      + `<span class="h-side is-${SUBJECT_SIDE[s]}">${mixed ? LEAN[SUBJECT_SIDE[s]] : `<span class="sr">${LEAN[SUBJECT_SIDE[s]]}</span>`}</span></li>`).join('');
    $('hNext').textContent = t.next;
    $('hNote').textContent = REMINDER;
    selectedPkgId = type === 'dd' ? 'rb-bundling-tahun' : 'rb-master-to';
    renderPackages();
    const promo = $('hPromo');
    promo.hidden = !(PROMO.on && PROMO.href);
    if (!promo.hidden) { promo.textContent = PROMO.label; promo.href = PROMO.href; }
    $('storyToast').textContent = '';
    showPhoto();
  }
  function renderPackages() {
    const box = $('hPackages');
    if (!box) return;
    const trackText = type === 'st' ? 'Rekomendasi jalur IPA' : type === 'sh' ? 'Rekomendasi jalur IPS' : 'Rekomendasi IPA & IPS';
    const trackPill = $('hTrackPill');
    if (trackPill) trackPill.textContent = trackText;
    box.innerHTML = PACKAGES.map((p) => {
      const on = p.id === selectedPkgId;
      return `
        <button type="button" class="h-pkg${on ? ' is-selected' : ''}" role="radio" aria-checked="${on}" data-pkg="${p.id}">
          <span class="h-pkg-top">
            <span class="h-pkg-tag">${esc(p.tag)}</span>
            ${p.badge ? `<span class="h-pkg-badge">${esc(p.badge)}</span>` : ''}
          </span>
          <strong class="h-pkg-name">${esc(p.name)}</strong>
          <span class="h-pkg-dur">${esc(p.duration)}</span>
          <span class="h-pkg-price">
            <s>${formatRupiah(p.normalPrice)}</s>
            <b>${formatRupiah(p.price)}</b>
            <em>${esc(p.discountLabel)}</em>
          </span>
          <ul class="h-pkg-feats">${p.features.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>
        </button>`;
    }).join('');
    const picked = PACKAGES.find((p) => p.id === selectedPkgId) || PACKAGES[1];
    const lbl = $('hCheckoutLabel');
    if (lbl) lbl.textContent = `Checkout ${picked.tag} · ${formatRupiah(picked.price)}`;
    const badge = $('hPaidBadge');
    if (badge) {
      if (lastOrder) {
        badge.hidden = false;
        badge.textContent = `Simulasi pembayaran selesai: ${lastOrder.pkgName} (${lastOrder.id})`;
      } else {
        badge.hidden = true;
      }
    }
  }
  function showLean(now) {
    clearTimeout(leanTimer);
    const apply = (v) => {
      root.style.setProperty('--lean', `${v}%`);
      root.style.setProperty('--lean-f', (v / 100).toFixed(4));
    };
    apply(now || reduced ? lean : 50);
    if (!now && !reduced) leanTimer = setTimeout(() => apply(lean), 750);
  }

  // ---- the first screen, placed around the figures. Picture box (cover), then the title right above the heads (scaled
  // down if the room is short), the card next to them (desktops) or under them (phones), the faces under the name plate.
  function setMode(m) {
    for (const k of ['wide', 'split', 'poster']) root.classList.toggle('is-' + k, m === k);
  }
  let hexAr = 0, hexMode = '';
  function fitHex(mode) {   // the viewBox hugs the drawing, labels included, so the hexagon gets all of the card's width
    const isPoster = mode === 'poster' ? 'poster' : 'land';
    if (hexAr && hexMode === isPoster) return hexAr;
    const svg = $('hHex').firstElementChild, g = svg && svg.querySelector('.hg-all');
    let b = null;
    try { b = g && g.getBBox(); } catch { /* not rendered */ }
    if (!b || !b.width) return 1.55;
    const vb = [b.x - 5, b.y - 5, b.width + 10, b.height + 10];
    svg.setAttribute('viewBox', vb.map((v) => v.toFixed(1)).join(' '));
    hexAr = vb[2] / vb[3];
    hexMode = isPoster;
    return hexAr;
  }
  function measureTitle() {
    root.style.setProperty('--ts', '1');
    root.style.setProperty('--tw', '2400px');
    const w = Math.max(...[...titleBox.querySelectorAll('.h-who, .h-type, .h-lean')].map((e) => e.offsetWidth));
    return { h: titleBox.offsetHeight, w: w + 8 };
  }
  // k: big screens draw the summary, card, plate and faces k times their size (1 up to about 1920x1000)
  function landscape(mode, W, H, B, P, T, ar, k) {
    const F = BANDS.wide, s = Math.max(W / F.aspect, H), iw = s * F.aspect, fw = F.width[avatar] * iw;
    const wide = mode === 'wide';
    let aw = wide ? clamp(W * 0.22, 280, 360 * k) : 0, cw = wide ? clamp(W * 0.36, 380, 540 * k) : clamp(W * 0.42, 330, 480);
    const want = wide ? (P.l + aw + (W - P.r - cw)) / 2 : (P.l + W - P.r - cw - 24) / 2;
    const ix = clamp(want - iw / 2, W - iw, 0), fx = ix + iw / 2;
    if (wide) {
      aw = Math.min(aw, fx - fw / 2 - 32 - P.l);
      cw = Math.min(cw, W - P.r - (fx + fw / 2 + 32));
      if (aw < 250 * k || cw < 340 * k) return null;                 // the pair is too wide here: the split layout
    } else cw = Math.min(cw, W - P.r - (fx + fw / 2 + 24));
    const cl = W - P.r - cw, tg = Math.round(clamp(H * 0.018, 8, 18));
    let iy = clamp(B + 6 + T.h + tg - F.top * s, H - s, 0), ft = iy + F.top * s;
    const nat = (cw - 36 * k) / ar + 118 * k, ch = Math.min(nat, H - B - 28);
    const ctFor = (top) => (wide ? clamp(top - 12, B + 12, H - 16 - ch) : clamp(B + 12 + (H - B - 28 - ch) / 2, B + 12, H - 16 - ch));
    let ct = ctFor(ft);
    // the title is centred on the figures; it may pass over the card only where the card starts below it
    const twMax = Math.min(2 * (fx - P.l), 2 * (W - P.r - fx), wide ? 820 * k : 700, ct < ft - tg - 2 ? 2 * (cl - 24 - fx) : Infinity);
    const tsW = Math.min(1, twMax / T.w);
    let ts = Math.min(tsW, (ft - tg - B - 6) / T.h);
    if (ts < 0.72) {                                                 // short screen: a smaller title, and the picture moves down for the rest
      ts = Math.min(tsW, 0.72);
      iy = B + 6 + T.h * ts + tg - F.top * s; ft = iy + F.top * s; ct = ctFor(ft);
    }
    const fb = ft + (F.feet - F.top) * s, dy = fb + 30 * k;
    const lowDock = dy + (wide ? 70 * k : 50) > H - (wide ? 52 * k : 12);
    return { mode, frame: 'wide', k, s, iw, ix, iy, ft, fb, fx, fw, ts, tx: fx, tw: twMax, tg, cl, ct, cw, ch,
      al: P.l, aw: Math.max(0, aw), dock: lowDock ? (wide ? 'aside' : 'low') : 'stage', dx: fx, dy, sl: wide ? fx - fw / 2 : 0, sr: W - (fx + fw / 2) };
  }
  function poster(W, H, B, P, T, ar) {
    const F = BANDS.tall, cover = Math.max(W / F.aspect, H), side = Math.max(P.l, P.r);
    const cw = Math.min(W - 24, 520), cl = (W - cw) / 2, nat = (cw - 28) / ar + 100;
    const tg = 8, plate = 26, dockH = 56, gapC = 10, foot = 12;
    const ts0 = Math.min(1, (W - 2 * side) / T.w);
    let s = cover, ts = ts0;
    const band = () => (F.feet - F.top) * s;
    // portrait tablets: the cover picture would make the figures huge; a smaller one leaves room (its sides melt into the blur)
    if (band() > H * 0.34) s = Math.max(cover * 0.82, (H * 0.34) / (F.feet - F.top));
    const room = () => H - (B + 2 + T.h * ts + tg + band() + plate + gapC + foot);   // left for the faces and the card
    const dockIn = room() - dockH >= nat * 0.8;
    let ch = room() - (dockIn ? dockH : 0);
    if (ch < nat * 0.86) { ts = Math.max(0.8 * ts0, ts0 - (nat * 0.86 - ch) / T.h); ch = room() - (dockIn ? dockH : 0); }
    if (ch < nat * 0.86) { s = Math.max(cover * 0.78, s - (nat * 0.86 - ch) / (F.feet - F.top)); ch = room() - (dockIn ? dockH : 0); }
    ch = Math.min(ch, nat * 1.04);
    const used = B + 2 + T.h * ts + tg + band() + plate + (dockIn ? dockH : 0) + gapC + ch + foot;
    const ft = B + 2 + Math.max(0, H - used) * 0.4 + T.h * ts + tg;   // a tall screen: a little air above the title
    const iw = s * F.aspect, fb = ft + band();
    return { mode: 'poster', frame: 'tall', k: 1, s, iw, ix: (W - iw) / 2, iy: ft - F.top * s, ft, fb, fx: W / 2, fw: F.width[avatar] * iw, ts,
      tx: W / 2, tw: W - 2 * side, tg, cl, ct: fb + plate + (dockIn ? dockH : 0) + gapC, cw, ch,
      al: 0, aw: 0, dock: dockIn ? 'stage' : 'low', dx: W / 2, dy: fb + plate, sl: 0, sr: 0 };
  }
  // the faces: under the name plate, in the summary on the left (short desktop screens), or at the start of the part below
  function placeDock(where) {
    const host = where === 'low' ? dockLow : where === 'aside' ? aside : stage;
    dockLow.hidden = where !== 'low';
    if (dock.parentNode === host) return;
    const had = dock.contains(document.activeElement) ? document.activeElement : null;
    if (host === stage) stage.insertBefore(dock, card); else host.append(dock);
    if (had) had.focus({ preventScroll: true });
  }
  let raf = 0;
  function layout() {
    raf = 0;
    if (!isOpen) return;
    const W = stage.clientWidth, H = stage.clientHeight - (parseFloat(getComputedStyle(stage).paddingBottom) || 0);
    if (!W || !H) return;
    const cs = getComputedStyle(bar), B = bar.offsetHeight, P = { l: parseFloat(cs.paddingLeft) || 16, r: parseFloat(cs.paddingRight) || 16 };
    let g = null;
    const st = root.style;
    for (const m of modeFor(W, H) === 'wide' ? ['wide', 'split'] : [modeFor(W, H)]) {
      setMode(m);
      const k = m === 'wide' ? clamp(Math.min(W / 1920, H / 1000), 1, 1.5) : 1;
      st.setProperty('--k', k.toFixed(3));
      const ar = fitHex(m), T = measureTitle();
      g = m === 'poster' ? poster(W, H, B, P, T, ar) : landscape(m, W, H, B, P, T, ar, k);
      if (g) break;
    }
    for (const k of ['ix', 'iy', 'iw', 'ft', 'fb', 'fx', 'fw', 'tx', 'tw', 'tg', 'cl', 'ct', 'cw', 'ch', 'al', 'aw', 'dx', 'dy', 'sl', 'sr']) st.setProperty('--' + k, `${Math.round(g[k] * 10) / 10}px`);
    st.setProperty('--ih', `${Math.round(g.s * 10) / 10}px`);
    st.setProperty('--ts', g.ts.toFixed(3));
    root.classList.toggle('is-loose', g.ix > 1 || g.ix + g.iw < W - 1);
    placeDock(g.dock);
    st.removeProperty('--am');
    if (g.dock === 'aside') {                                        // the summary grows: keep it on screen, or send the faces below
      const h = aside.offsetHeight * g.k;
      if (h > H - B - 28 || dock.offsetWidth * g.k > g.aw + 1) placeDock('low');
      else st.setProperty('--am', `${Math.round(clamp((g.ft + g.fb) / 2, B + 12 + h / 2, H - 16 - h / 2))}px`);
    }
    if (g.frame === 'wide' && g.iw * (window.devicePixelRatio || 1) > 2100) hiRes = true;   // only ever upgrades
    geo = g;
    lastLayoutW = W;
    updateScene();
  }
  const relayout = () => {
    if (!isOpen || raf) return;
    // Ignore mobile URL bar height-only jitter while scrolled down in poster mode
    if (geo.mode === 'poster' && root.scrollTop > 40 && Math.abs(stage.clientWidth - lastLayoutW) < 2) return;
    raf = requestAnimationFrame(layout);
  };
  addEventListener('resize', relayout);
  if (document.fonts) {
    if (document.fonts.status !== 'loaded') document.fonts.ready.then(() => { hexAr = 0; relayout(); });
    document.fonts.addEventListener?.('loadingdone', () => { hexAr = 0; relayout(); });
  }

  // ---- sections come up as they scroll into view; the Story image waits until scrolling is genuinely idle (>=340ms)
  let storyWanted = false, storyIdleTimer = 0, storyIdleId = 0, scrollRaf = 0, wasScrolled = false, wasPast = false;
  function cancelStorySchedule() {
    clearTimeout(storyIdleTimer); storyIdleTimer = 0;
    if (storyIdleId && 'cancelIdleCallback' in window) { cancelIdleCallback(storyIdleId); storyIdleId = 0; }
  }
  function scheduleStory() {
    cancelStorySchedule();
    if (!isOpen || !storyWanted) return;
    storyIdleTimer = setTimeout(() => {
      storyIdleTimer = 0;
      if (!isOpen || !storyWanted) return;
      const run = () => { storyIdleId = 0; if (isOpen && storyWanted) makeStory().catch(() => {}); };
      if ('requestIdleCallback' in window) storyIdleId = requestIdleCallback(run, { timeout: 600 });
      else run();
    }, 340);
  }
  const io = new IntersectionObserver((es) => {
    for (const e of es) if (e.isIntersecting) { e.target.classList.add('seen'); io.unobserve(e.target); }
  }, { root, rootMargin: '0px 0px -4% 0px' });
  const storyIo = new IntersectionObserver((es) => {
    if (es.some((e) => e.isIntersecting)) { storyWanted = true; scheduleStory(); }
  }, { root, rootMargin: '0px 0px 500px 0px' });
  function watch() {
    io.disconnect();
    for (const s of sections) { s.classList.toggle('seen', reduced); if (!reduced) io.observe(s); }
    root.classList.toggle('reveal', !reduced);
    storyIo.disconnect(); storyIo.observe($('hStory'));
  }
  root.addEventListener('scroll', () => {
    if (storyWanted && !story) scheduleStory();
    if (scrollRaf) return;
    scrollRaf = requestAnimationFrame(() => {
      scrollRaf = 0;
      const y = root.scrollTop;
      const sc = y > 6;
      const pa = y > Math.max(80, geo.ft * 0.8);
      if (sc !== wasScrolled) { wasScrolled = sc; root.classList.toggle('scrolled', sc); }
      if (pa !== wasPast) { wasPast = pa; root.classList.toggle('past', pa); }
    });
  }, { passive: true });

  // ---- open / close
  function setInert(on) {
    if (on) {
      madeInert = [...document.body.children].filter((el) => el !== root && el.id !== 'checkoutModal' && !el.inert && !(el instanceof HTMLScriptElement));
      madeInert.forEach((el) => { el.inert = true; });
    } else { madeInert.forEach((el) => { el.inert = false; }); madeInert = []; }
  }
  async function open(data = null, { instant = false, from = null } = {}) {
    if (busy) return;
    if (data) { ({ nama = '', kelas = '', email = '', telepon = '' } = data); compute(data.answers); }
    if (!answers.length) return;
    returnTo = from || document.activeElement;
    render();
    preloadStory(avatar, profId);
    storyWanted = false;
    if (isOpen) { root.scrollTop = 0; layout(); showLean(true); watch(); return; }
    isOpen = true;
    onOpen();
    setInert(true);
    document.body.classList.add('hasil-open');
    root.hidden = false;
    root.scrollTop = 0;
    wasScrolled = false; wasPast = false;
    root.classList.remove('scrolled', 'past', 'closing');
    layout();
    watch();
    showLean(instant);
    clearTimeout(openTimer);
    if (!reduced && !instant) {
      root.classList.add('opening');
      openTimer = setTimeout(() => root.classList.remove('opening'), 1900);
    }
    $('hTitle').focus({ preventScroll: true });
    if (location.hash !== HASH) { try { history.pushState({ hasil: 1 }, '', HASH); pushed = true; } catch { /* ignore */ } }
  }
  async function close({ popped = false, focus = true } = {}) {
    if (!isOpen || busy) return;
    busy = true;
    if (pushed && !popped) { pushed = false; history.back(); }
    if (popped) pushed = false;
    clearTimeout(openTimer); clearTimeout(leanTimer); cancelStorySchedule();
    if (scrollRaf) { cancelAnimationFrame(scrollRaf); scrollRaf = 0; }
    root.classList.remove('opening');
    if (!reduced) { root.classList.add('closing'); await wait(280); }
    root.hidden = true;
    root.classList.remove('closing');
    document.body.classList.remove('hasil-open');
    setInert(false);
    isOpen = false; busy = false;
    onClose();
    if (focus) (returnTo && returnTo.isConnected && returnTo.offsetParent ? returnTo : $('rOpen')).focus({ preventScroll: true });
  }
  addEventListener('popstate', () => { if (isOpen && location.hash !== HASH) close({ popped: true }); });
  document.addEventListener('keydown', (e) => {
    if (!isOpen || e.key !== 'Escape' || e.defaultPrevented) return;
    e.preventDefault(); e.stopPropagation();
    close();
  }, true);

  // ---- controls
  $('hBack').addEventListener('click', async () => { await close({ focus: false }); onBack(); });
  $('hRetry').addEventListener('click', async () => { await close({ focus: false }); onRetry(); });
  $('hPackages')?.addEventListener('click', (e) => {
    const cardBtn = e.target.closest('[data-pkg]');
    if (!cardBtn) return;
    selectedPkgId = cardBtn.dataset.pkg;
    renderPackages();
  });
  $('hCheckoutBtn')?.addEventListener('click', () => {
    onCheckout({
      pkgId: selectedPkgId,
      type,
      typeName: TYPES[type].name,
      subjects: TYPES[type].subjects,
      nama,
      kelas,
      email,
      telepon,
      from: $('hCheckoutBtn'),
    });
  });
  dock.addEventListener('change', (e) => {
    const { name, value } = e.target;
    if (name === 'avatar') pick({ avatar: value });
    else if (name === 'profesi') pick({ prof: value });
  });
  $('hJobs').addEventListener('click', (e) => {
    const b = e.target.closest('.h-see');
    if (!b) return;
    pick({ prof: b.dataset.prof });
    root.scrollTo({ top: 0, behavior: reduced ? 'instant' : 'smooth' });
    dock.querySelector(`input[name="profesi"][value="${b.dataset.prof}"]`)?.focus({ preventScroll: true });
  });
  $('hCue').addEventListener('click', () => root.scrollTo({ top: stage.offsetHeight - bar.offsetHeight, behavior: reduced ? 'instant' : 'smooth' }));
  $('hShareTop').addEventListener('click', () => {
    $('hStory').scrollIntoView({ behavior: reduced ? 'instant' : 'smooth', block: 'start' });
    storyWanted = true;
    makeStory().catch(() => {});
  });
  $('hPdf').addEventListener('click', () => print());
  // printing (the button or Ctrl/Cmd+P): every section shown, and a PDF file name that says what it is.
  // No nickname in it: the document title can end up in analytics.
  let docTitle = '';
  addEventListener('beforeprint', () => {
    if (!isOpen) return;
    sections.forEach((s) => s.classList.add('seen'));
    docTitle = document.title;
    document.title = `Peta Minat - Penjelajah ${TYPES[type].name}`;
  });
  addEventListener('afterprint', () => { if (docTitle) { document.title = docTitle; docTitle = ''; } });

  // ---- Instagram Story: a 1080x1920 image made in the browser, then the share sheet (phones) or a download
  const frame = $('storyFrame'), storyImg = $('storyImg'), storyShare = $('storyShare'), storySave = $('storySave'), toast = $('storyToast');
  let story = null, storyJob = 0;                                   // { key, blob, url, type, prof }
  const canShareFiles = (() => {
    try { return !!(navigator.canShare && navigator.canShare({ files: [new File([new Blob(['x'], { type: 'image/png' })], 'x.png', { type: 'image/png' })] })); }
    catch { return false; }
  })();
  storyShare.hidden = !canShareFiles;
  $('storyHint').textContent = canShareFiles
    ? 'Ketuk Bagikan ke Story, lalu pilih Instagram. Bisa juga simpan dulu ke galeri.'
    : 'Simpan gambarnya, lalu unggah dari galeri ke Instagram Story. Di laptop? Kirim dulu gambarnya ke HP-mu.';
  const siteLink = () => (location.host + location.pathname).replace(/\/(index|landing)\.html$/, '').replace(/\/$/, '');
  async function makeStory() {
    if (!answers.length) return null;
    const name = $('storyName').checked ? nama : '';
    const key = JSON.stringify([answers, avatar, profId, name]);
    if (story && story.key === key) return story;
    const job = ++storyJob;
    frame.setAttribute('aria-busy', 'true');
    storyShare.disabled = storySave.disabled = true;
    try {
      const blob = await renderStory({ type, ...prof, name, avatar, prof: profId, profName: PROFESI[profId].name, link: siteLink(), label: '' });
      if (job !== storyJob) return null;                            // a newer request (name, profession) took over
      if (story) URL.revokeObjectURL(story.url);
      story = { key, blob, url: URL.createObjectURL(blob), type, prof: profId };
      storyImg.src = story.url;
      storyImg.alt = `Gambar Story Peta Minat: Penjelajah ${TYPES[type].name}, chibi versi ${PROFESI[profId].name}, dengan hexagon kekuatan.`;
      return story;
    } catch (err) {
      if (job === storyJob) toast.textContent = 'Gambarnya gagal dibuat. Coba lagi, ya.';
      throw err;
    } finally {
      if (job === storyJob) { frame.setAttribute('aria-busy', 'false'); storyShare.disabled = storySave.disabled = false; }
    }
  }
  const fileName = () => `peta-minat-${TYPES[story.type].name.toLowerCase().replace(/\s+/g, '-')}-${story.prof}.png`;
  async function saveStory() {
    try { if (!(await makeStory())) return; } catch { return; }
    const a = document.createElement('a');
    a.href = story.url; a.download = fileName();
    document.body.append(a); a.click(); a.remove();
    toast.textContent = 'Gambar tersimpan. Unggah ke Story dari galerimu, ya.';
  }
  $('storyName').addEventListener('change', () => { toast.textContent = ''; makeStory().catch(() => {}); });
  storySave.addEventListener('click', saveStory);
  storyShare.addEventListener('click', async () => {
    try { if (!(await makeStory())) return; } catch { return; }
    // files only: with extra text some apps (Instagram among them) take the text and drop the picture
    const file = new File([story.blob], fileName(), { type: 'image/png' });
    try { await navigator.share({ files: [file] }); toast.textContent = ''; }
    catch (err) { if (!err || err.name !== 'AbortError') saveStory(); }
  });
  $('hInvite').addEventListener('click', async () => {
    const url = `${location.origin}${location.pathname}?${SHARE_UTM}`;
    const text = `Aku Penjelajah ${TYPES[type].name}! Kamu tipe apa? Cek Peta Minatmu di ${url} #JurusanBukanUkuran`;
    if (navigator.share) {
      try { await navigator.share({ title: 'Peta Minat · Beda Jalan, Satu Tujuan', text }); return; }
      catch (err) { if (err && err.name === 'AbortError') return; }
    }
    try { await navigator.clipboard.writeText(text); toast.textContent = 'Tautan disalin. Tempel ke chat temanmu, ya!'; }
    catch { toast.textContent = text; }                                       // no clipboard: show the text to copy by hand
  });

  return {
    open, close,
    markPurchased(order) { lastOrder = order; renderPackages(); },
    get isOpen() { return isOpen; },
    // the last answer is in: start fetching the room the page will open on, then the faces
    preload(list) {
      compute(list);
      const W = innerWidth, H = innerHeight;
      new Image().src = sceneSrc(frameFor(W, H), profId, avatar, hiRes || hiResFor(W, H));
      setTimeout(() => {
        for (const id of profOpts) new Image().src = thumbSrc(id, avatar);
        for (const w of Object.keys(AVATARS)) new Image().src = thumbSrc(profId, w);
      }, 500);
    },
  };
}
