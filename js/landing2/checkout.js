// Simulated Ruangguru package checkout modal with dummy QRIS mockup (unlocked after completing the Peta Minat quiz).
import { PACKAGES, VOUCHERS, waLink } from './config.js?v=2c99297a89';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function formatRupiah(amount) {
  return 'Rp' + Math.max(0, Math.round(amount)).toLocaleString('id-ID');
}

// Deterministic decorative QR matrix (29x29) with authentic finder/alignment/timing patterns for mockup display.
// Clearly non-scannable dummy visual: never encodes any real payment payload.
function buildDummyQrSvg(seedText) {
  const N = 29;
  const grid = Array.from({ length: N }, () => Array(N).fill(0));
  const locked = Array.from({ length: N }, () => Array(N).fill(false));

  const set = (r, c, v) => {
    if (r >= 0 && r < N && c >= 0 && c < N) { grid[r][c] = v; locked[r][c] = true; }
  };
  const finder = (r0, c0) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const inBox = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const on = inBox && (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
        set(r0 + dr, c0 + dc, on ? 1 : 0);
      }
    }
  };
  finder(0, 0);
  finder(0, N - 7);
  finder(N - 7, 0);

  // Alignment pattern near bottom-right
  const ar = N - 9, ac = N - 9;
  for (let dr = 0; dr < 5; dr++) {
    for (let dc = 0; dc < 5; dc++) {
      const on = dr === 0 || dr === 4 || dc === 0 || dc === 4 || (dr === 2 && dc === 2);
      set(ar + dr, ac + dc, on ? 1 : 0);
    }
  }
  // Timing lines
  for (let i = 8; i < N - 8; i++) {
    set(6, i, i % 2 === 0 ? 1 : 0);
    set(i, 6, i % 2 === 0 ? 1 : 0);
  }
  // Clear center logo box
  for (let r = 11; r <= 17; r++) {
    for (let c = 11; c <= 17; c++) set(r, c, 0);
  }
  // Deterministic pseudo-random fill for remaining modules
  let h = 2166136261;
  for (let i = 0; i < seedText.length; i++) { h ^= seedText.charCodeAt(i); h = Math.imul(h, 16777619); }
  const nextBit = () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return (h >>> 0) % 100 < 52 ? 1 : 0; };
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      if (!locked[r][c]) grid[r][c] = nextBit();
    }
  }

  let rects = '';
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      if (grid[r][c]) rects += `<rect x="${c + 2}" y="${r + 2}" width="1" height="1" rx="0.18"/>`;
    }
  }
  const vb = N + 4;
  return `<svg class="co-qr-svg" viewBox="0 0 ${vb} ${vb}" aria-hidden="true">
    <rect width="${vb}" height="${vb}" fill="#ffffff"/>
    <g fill="#0A2540">${rects}</g>
    <rect x="13" y="13" width="7" height="7" rx="1.6" fill="#ffffff" stroke="#2EB5C0" stroke-width="0.55"/>
    <text x="16.5" y="17.7" text-anchor="middle" font-family="Inter,sans-serif" font-weight="800" font-size="3.1" fill="#0A2540">RG</text>
  </svg>`;
}

export function createCheckout({ onSuccess = () => {} } = {}) {
  const $ = (id) => document.getElementById(id);
  const root = $('checkoutModal');
  const dialog = $('coDialog');
  if (!root || !dialog) return { open() {}, close() {}, get isOpen() { return false; } };

  const stepEls = [null, $('coStep1'), $('coStep2'), $('coStep3')];
  const indEls = [...root.querySelectorAll('[data-co-ind]')];
  const stepLabelEl = $('coStepLabel');
  const titleEl = $('coTitle');
  const contextEl = $('coContext');
  const pkgListEl = $('coPkgList');
  const namaEl = $('coNama');
  const kelasEl = $('coKelas');
  const emailEl = $('coEmail');
  const telpEl = $('coTelp');
  const errEl = $('coFormErr');
  const voucherInput = $('coVoucherInput');
  const voucherStatus = $('coVoucherStatus');
  const voucherChip = $('coVoucherChip');

  let isOpen = false;
  let step = 1;
  let selectedPkgId = PACKAGES[1].id;
  let voucher = null;
  let order = null;
  let ctx = { type: 'dd', typeName: 'Dua Dunia', subjects: [] };
  let returnTo = null;
  let timerId = 0;
  let remainSec = 900;
  let verifying = false;

  const getPkg = () => PACKAGES.find((p) => p.id === selectedPkgId) || PACKAGES[1];

  function calcTotals() {
    const pkg = getPkg();
    const promoDisc = Math.max(0, pkg.normalPrice - pkg.price);
    const voucherDisc = voucher ? Math.round((pkg.price * voucher.percent) / 100) : 0;
    const total = Math.max(0, pkg.price - voucherDisc);
    return { pkg, promoDisc, voucherDisc, total };
  }

  function trackName(type) {
    if (type === 'st') return 'Sains-Teknologi (IPA)';
    if (type === 'sh') return 'Sosial-Humaniora (IPS)';
    return 'Lintas Rumpun (IPA & IPS)';
  }

  function renderPackages() {
    pkgListEl.innerHTML = PACKAGES.map((p) => {
      const checked = p.id === selectedPkgId;
      return `
        <label class="co-pkg${checked ? ' is-selected' : ''}">
          <input type="radio" name="coPkg" value="${p.id}"${checked ? ' checked' : ''}>
          <span class="co-pkg-radio" aria-hidden="true"></span>
          <span class="co-pkg-info">
            <span class="co-pkg-top">
              <strong>${esc(p.name)}</strong>
              ${p.badge ? `<span class="co-pkg-badge">${esc(p.badge)}</span>` : ''}
            </span>
            <span class="co-pkg-dur">${esc(p.duration)}</span>
          </span>
          <span class="co-pkg-price">
            <s>${formatRupiah(p.normalPrice)}</s>
            <b>${formatRupiah(p.price)}</b>
          </span>
        </label>`;
    }).join('');
  }

  function renderSummary() {
    const { pkg, promoDisc, voucherDisc, total } = calcTotals();
    $('coSumNormal').textContent = formatRupiah(pkg.normalPrice);
    $('coSumPromo').textContent = `-${formatRupiah(promoDisc)}`;
    const vRow = $('coSumVoucherRow');
    vRow.hidden = !voucher;
    if (voucher) {
      $('coSumVoucherCode').textContent = voucher.code;
      $('coSumVoucherAmt').textContent = `-${formatRupiah(voucherDisc)}`;
    }
    $('coSumTotal').textContent = formatRupiah(total);
    $('coToQrisLabel').textContent = `Bayar dengan QRIS · ${formatRupiah(total)}`;
  }

  function setStep(n) {
    step = n;
    clearInterval(timerId);
    stepEls.forEach((el, idx) => { if (el) el.hidden = idx !== n; });
    indEls.forEach((el) => {
      const i = +el.dataset.coInd;
      el.classList.toggle('is-active', i === n);
      el.classList.toggle('is-done', i < n);
    });
    if (n === 1) {
      stepLabelEl.textContent = 'Langkah 1 dari 2 · Ringkasan';
      titleEl.textContent = 'Checkout Paket Belajar';
    } else if (n === 2) {
      stepLabelEl.textContent = 'Langkah 2 dari 2 · Pembayaran QRIS';
      titleEl.textContent = 'Scan QRIS untuk Membayar';
      startTimer();
    } else {
      stepLabelEl.textContent = 'Transaksi Selesai · Simulasi';
      titleEl.textContent = 'Paket Belajar Siap Dipakai';
    }
    dialog.scrollTop = 0;
  }

  function startTimer() {
    clearInterval(timerId);
    remainSec = 900;
    const paint = () => {
      const m = String(Math.floor(remainSec / 60)).padStart(2, '0');
      const s = String(remainSec % 60).padStart(2, '0');
      $('coTimer').textContent = `${m}:${s}`;
    };
    paint();
    timerId = setInterval(() => {
      if (remainSec > 0) remainSec--;
      paint();
    }, 1000);
  }

  function applyVoucher(rawCode) {
    const code = String(rawCode || '').trim().toUpperCase();
    if (!code) {
      voucher = null;
      voucherStatus.textContent = '';
      voucherStatus.className = 'co-voucher-status';
      renderSummary();
      return;
    }
    const found = VOUCHERS[code];
    if (!found) {
      voucher = null;
      voucherStatus.textContent = 'Kode promo tidak ditemukan. Coba PETAMINAT10.';
      voucherStatus.className = 'co-voucher-status is-err';
      renderSummary();
      return;
    }
    voucher = found;
    voucherInput.value = found.code;
    voucherStatus.textContent = `${found.label} aktif!`;
    voucherStatus.className = 'co-voucher-status is-ok';
    renderSummary();
  }

  function makeOrderId() {
    const d = new Date();
    const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
    const rand = String(1000 + Math.floor(Math.random() * 9000));
    return `RG-PM-${ymd}-${rand}`;
  }

  function goToQris() {
    const nama = namaEl.value.trim();
    const kelas = kelasEl.value.trim();
    const email = emailEl.value.trim();
    const telp = telpEl.value.trim();
    const digits = telp.replace(/\D/g, '');

    if (nama.length < 2) {
      errEl.textContent = 'Isi nama penerima akses dulu, ya.';
      namaEl.focus();
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errEl.textContent = 'Format email belum valid. Contoh: nama@email.com';
      emailEl.focus();
      return;
    }
    if (digits.length < 9) {
      errEl.textContent = 'Isi nomor WhatsApp aktif (minimal 9 angka).';
      telpEl.focus();
      return;
    }
    errEl.textContent = '';

    const { pkg, total } = calcTotals();
    order = {
      id: makeOrderId(),
      pkgId: pkg.id,
      pkgName: pkg.name,
      duration: pkg.duration,
      total,
      nama,
      kelas,
      email,
      telp,
      typeName: ctx.typeName,
      track: trackName(ctx.type),
    };

    $('coOrderId').textContent = order.id;
    $('coOrderPkg').textContent = `${order.pkgName} · ${order.duration}`;
    $('coQrisAmount').textContent = formatRupiah(order.total);
    $('coQrFrame').innerHTML = buildDummyQrSvg(`${order.id}|${order.pkgId}|${order.total}`);
    $('coCopyAmount').textContent = 'Salin nominal';
    setStep(2);
  }

  function confirmPayment() {
    if (verifying || !order) return;
    verifying = true;
    const btn = $('coConfirmPay');
    const orig = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'Memverifikasi pembayaran…';
    setTimeout(() => {
      verifying = false;
      btn.disabled = false;
      btn.textContent = orig;
      if (!isOpen || !order) return;
      const timeStr = new Intl.DateTimeFormat('id-ID', {
        day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
      }).format(new Date()) + ' WIB';
      $('coDonePkg').textContent = order.pkgName;
      $('coDoneId').textContent = order.id;
      $('coDoneBuyer').textContent = `${order.nama} (${order.email})`;
      $('coDoneTrack').textContent = `Penjelajah ${order.typeName} · ${order.track}`;
      $('coDoneTime').textContent = timeStr;
      $('coDoneTotal').textContent = formatRupiah(order.total);
      $('coDoneWa').href = waLink(
        `Halo, saya baru menyelesaikan simulasi checkout paket ${order.pkgName} (${formatRupiah(order.total)}, No. Pesanan ${order.id}) setelah Tes Peta Minat sebagai Penjelajah ${order.typeName}.`
      );
      setStep(3);
      onSuccess(order);
    }, 900);
  }

  function open(opts = {}) {
    ctx = {
      type: opts.type || 'dd',
      typeName: opts.typeName || 'Dua Dunia',
      subjects: opts.subjects || [],
    };
    selectedPkgId = opts.pkgId || (ctx.type === 'dd' ? 'rb-bundling-tahun' : 'rb-master-to');
    returnTo = opts.from || document.activeElement;
    voucher = null;
    order = null;
    errEl.textContent = '';
    voucherInput.value = '';
    voucherStatus.textContent = '';
    voucherStatus.className = 'co-voucher-status';

    if (opts.nama && !namaEl.value) namaEl.value = opts.nama;
    else if (opts.nama) namaEl.value = opts.nama;
    if (opts.kelas) kelasEl.value = opts.kelas;
    if (opts.email) emailEl.value = opts.email;
    if (opts.telepon) telpEl.value = opts.telepon;

    const topSubjects = (ctx.subjects || []).slice(0, 3).join(', ');
    contextEl.innerHTML = `<span class="co-ctx-dot is-${esc(ctx.type)}" aria-hidden="true"></span><div><strong>Hasil Tes Minatmu: Penjelajah ${esc(ctx.typeName)}</strong><span>Rekomendasi fokus: ${esc(trackName(ctx.type))}${topSubjects ? ` · ${esc(topSubjects)}` : ''}</span></div>`;

    renderPackages();
    renderSummary();
    setStep(1);

    isOpen = true;
    root.hidden = false;
    titleEl.focus({ preventScroll: true });
  }

  function close() {
    if (!isOpen) return;
    clearInterval(timerId);
    verifying = false;
    isOpen = false;
    root.hidden = true;
    if (returnTo && returnTo.isConnected) returnTo.focus({ preventScroll: true });
  }

  // ---- events
  pkgListEl.addEventListener('change', (e) => {
    const r = e.target.closest('input[name="coPkg"]');
    if (!r) return;
    selectedPkgId = r.value;
    renderPackages();
    renderSummary();
  });
  $('coVoucherApply').addEventListener('click', () => applyVoucher(voucherInput.value));
  voucherInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); applyVoucher(voucherInput.value); }
  });
  voucherChip.addEventListener('click', () => applyVoucher(voucherChip.dataset.code));
  $('coToQris').addEventListener('click', goToQris);
  $('coBackStep1').addEventListener('click', () => setStep(1));
  $('coConfirmPay').addEventListener('click', confirmPayment);
  $('coFinishBtn').addEventListener('click', close);
  $('coClose').addEventListener('click', close);
  $('coCopyAmount').addEventListener('click', async () => {
    if (!order) return;
    const btn = $('coCopyAmount');
    try {
      await navigator.clipboard.writeText(String(order.total));
      btn.textContent = 'Tersalin!';
    } catch {
      btn.textContent = formatRupiah(order.total);
    }
    setTimeout(() => { btn.textContent = 'Salin nominal'; }, 1800);
  });
  root.addEventListener('click', (e) => { if (e.target === root) close(); });
  document.addEventListener('keydown', (e) => {
    if (!isOpen || e.key !== 'Escape') return;
    e.preventDefault();
    e.stopImmediatePropagation();
    close();
  }, true);

  return {
    open,
    close,
    get isOpen() { return isOpen; },
  };
}
