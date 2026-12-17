// Admin Dashboard controller for Beda Jalan, Satu Tujuan (adentify.vokara.sbs/admin.html)
import { API_BASE } from '../landing2/config.js?v=bce3d3bea1';
import { QUESTIONS, BOTH } from '../landing2/quiz-data.js?v=bce3d3bea1';
import { buildXlsxBlob, buildCsvBlob } from './xlsx.js?v=bce3d3bea1';

const TOKEN_KEY = 'adentify.admin.token.v1';
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const STATUS_LABEL = {
  biodata: 'Baru isi biodata',
  completed: 'Selesai tes',
  checkout: 'Simulasi checkout',
};
const TYPE_SHORT = {
  st: 'Penjelajah Cara Kerja (IPA)',
  sh: 'Penjelajah Manusia (IPS)',
  dd: 'Penjelajah Dua Dunia',
};

function fmtRp(n) {
  if (n === null || n === undefined || n === '') return '-';
  return 'Rp' + Number(n).toLocaleString('id-ID');
}

function fmtWib(iso) {
  if (!iso) return '-';
  try {
    return new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso)) + ' WIB';
  } catch {
    return iso;
  }
}

function waHrefFromPhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length < 8) return '';
  const norm = digits.startsWith('0') ? '62' + digits.slice(1) : digits.startsWith('62') ? digits : '62' + digits;
  return `https://wa.me/${norm}`;
}

function dateStamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

async function api(path, { method = 'GET', body, token } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let data = {};
  try { data = await res.json(); } catch { data = {}; }
  if (!res.ok) {
    const err = new Error(data.error || `Request gagal (${res.status}).`);
    err.status = res.status;
    throw err;
  }
  return data;
}

// ---- state
let token = '';
try { token = sessionStorage.getItem(TOKEN_KEY) || ''; } catch { token = ''; }
let configured = true;
let allItems = [];
let pendingDeleteId = '';

const authView = $('authView');
const dashView = $('dashView');
const authForm = $('authForm');
const authPass = $('authPass');
const authConfirm = $('authConfirm');
const authConfirmWrap = $('authConfirmWrap');
const authErr = $('authErr');
const dashToast = $('dashToast');

function setToken(t) {
  token = t || '';
  try {
    if (token) sessionStorage.setItem(TOKEN_KEY, token);
    else sessionStorage.removeItem(TOKEN_KEY);
  } catch { /* ignore */ }
}

function showToast(msg, isErr = false) {
  dashToast.textContent = msg;
  dashToast.className = isErr ? 'dash-toast is-err' : 'dash-toast';
  if (msg) {
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => { dashToast.textContent = ''; }, 4500);
  }
}

function showAuth(isSetup) {
  configured = !isSetup;
  dashView.hidden = true;
  authView.hidden = false;
  authForm.hidden = false;
  authErr.textContent = '';
  authPass.value = '';
  authConfirm.value = '';
  authConfirmWrap.hidden = !isSetup;
  authConfirm.required = isSetup;
  authPass.autocomplete = isSetup ? 'new-password' : 'current-password';
  if (isSetup) {
    $('authTitle').textContent = 'Buat Password Admin';
    $('authSub').textContent = 'Setup pertama kali. Password disimpan terenkripsi (PBKDF2) di Cloudflare D1 dan tidak tampil di kode publik.';
    $('authPassLabel').textContent = 'Password Admin Baru';
    $('authSubmit').textContent = 'Simpan & Masuk Dashboard';
  } else {
    $('authTitle').textContent = 'Login Dashboard Admin';
    $('authSub').textContent = 'Masukkan password admin untuk melihat data peserta dan export ke Excel.';
    $('authPassLabel').textContent = 'Password Admin';
    $('authSubmit').textContent = 'Masuk Dashboard';
  }
  authPass.focus({ preventScroll: true });
}

function showDashboard() {
  authView.hidden = true;
  dashView.hidden = false;
}

// ---- filters & table rendering
function getFiltered() {
  const q = ($('fSearch').value || '').trim().toLowerCase();
  const st = $('fStatus').value;
  const ty = $('fType').value;
  const filtered = allItems.filter((item) => {
    if (st !== 'all') {
      if (st === 'completed' && item.status !== 'completed' && item.status !== 'checkout') return false;
      if (st === 'checkout' && item.status !== 'checkout') return false;
      if (st === 'biodata' && item.status !== 'biodata') return false;
    }
    if (ty !== 'all' && item.result_type !== ty) return false;
    if (q) {
      const hay = [item.nama, item.kelas, item.email, item.telepon, item.result_label, item.profesi, item.checkout_pkg, item.checkout_order_id]
        .join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
  $('btnResetFilter').hidden = !(q || st !== 'all' || ty !== 'all');
  return filtered;
}

function renderStats(items) {
  const total = items.length;
  let biodataOnly = 0, completed = 0, checkout = 0, checkoutSum = 0;
  const types = { st: 0, sh: 0, dd: 0 };
  for (const r of items) {
    if (r.status === 'biodata') biodataOnly++;
    if (r.status === 'completed' || r.status === 'checkout') completed++;
    if (r.status === 'checkout') { checkout++; checkoutSum += Number(r.checkout_total || 0); }
    if (r.result_type in types) types[r.result_type]++;
  }
  const rate = total ? Math.round((completed / total) * 100) : 0;
  $('kpiTotal').textContent = total.toLocaleString('id-ID');
  $('kpiTotalSub').textContent = `${biodataOnly} baru isi biodata`;
  $('kpiCompleted').textContent = completed.toLocaleString('id-ID');
  $('kpiRate').textContent = `${rate}% rasio selesai`;
  $('kpiSt').textContent = types.st;
  $('kpiSh').textContent = types.sh;
  $('kpiDd').textContent = types.dd;
  const tSum = types.st + types.sh + types.dd || 1;
  $('barSt').style.width = `${(types.st / tSum) * 100}%`;
  $('barDd').style.width = `${(types.dd / tSum) * 100}%`;
  $('barSh').style.width = `${(types.sh / tSum) * 100}%`;
  $('kpiCheckout').textContent = checkout.toLocaleString('id-ID');
  $('kpiCheckoutAmt').textContent = `Total simulasi ${fmtRp(checkoutSum)}`;
}

function renderTable() {
  const items = getFiltered();
  const tbody = $('tableBody');
  const empty = $('emptyState');
  $('tblCount').textContent = `Menampilkan ${items.length} dari ${allItems.length} peserta`;

  if (!items.length) {
    tbody.innerHTML = '';
    empty.hidden = false;
    $('emptyMsg').textContent = allItems.length
      ? 'Tidak ada peserta yang cocok dengan filter atau pencarian ini.'
      : 'Belum ada peserta yang mengisi Tes Peta Minat.';
    return;
  }
  empty.hidden = true;
  tbody.innerHTML = items.map((r) => {
    const statusCls = r.status === 'checkout' ? 'b-checkout' : r.status === 'completed' ? 'b-completed' : 'b-biodata';
    const typeCls = r.result_type === 'st' ? 'b-st' : r.result_type === 'sh' ? 'b-sh' : r.result_type === 'dd' ? 'b-dd' : '';
    const waHref = waHrefFromPhone(r.telepon);
    const resultHtml = r.result_type
      ? `<span class="badge ${typeCls}">${esc(r.result_label || TYPE_SHORT[r.result_type] || r.result_type)}</span>
         ${r.ipa_pct != null ? `<div class="mini-split"><span>IPA ${r.ipa_pct}%</span><span class="mini-split-bar"><i style="width:${r.ipa_pct}%"></i></span><span>${r.ips_pct}% IPS</span></div>` : ''}`
      : '<span class="c-sub">Belum selesai</span>';
    const checkoutHtml = r.checkout_pkg
      ? `<strong class="c-name" style="font-size:13px">${esc(r.checkout_pkg)}</strong><span class="c-sub">${esc(fmtRp(r.checkout_total))} · ${esc(r.checkout_order_id || '-')}</span>`
      : '<span class="c-sub">-</span>';

    return `<tr>
      <td class="c-time">${esc(fmtWib(r.created_at))}</td>
      <td><strong class="c-name">${esc(r.nama)}</strong><span class="c-sub">${esc(r.kelas || '-')}</span></td>
      <td>
        <div class="c-contact">
          <a class="c-mail" href="mailto:${esc(r.email)}">${esc(r.email)}</a>
          ${r.telepon ? (waHref ? `<a class="c-wa" href="${esc(waHref)}" target="_blank" rel="noopener noreferrer">WA: ${esc(r.telepon)}</a>` : `<span class="c-sub">${esc(r.telepon)}</span>`) : '<span class="c-sub">No. HP belum diisi</span>'}
        </div>
      </td>
      <td><span class="badge ${statusCls}">${esc(STATUS_LABEL[r.status] || r.status)}</span></td>
      <td>${resultHtml}</td>
      <td>${checkoutHtml}</td>
      <td class="col-act">
        <div class="row-acts">
          <button type="button" class="r-btn" data-detail="${esc(r.id)}">Detail</button>
          <button type="button" class="r-btn r-btn-del" data-del="${esc(r.id)}">Hapus</button>
        </div>
      </td>
    </tr>`;
  }).join('');
}

async function loadSubmissions(silent = false) {
  const btn = $('btnRefresh');
  btn.disabled = true;
  try {
    const data = await api('/api/admin/submissions', { token });
    allItems = data.items || [];
    renderStats(allItems);
    renderTable();
    $('dashSync').textContent = `Diperbarui ${fmtWib(new Date().toISOString())}`;
    if (!silent) showToast(`Data diperbarui (${allItems.length} peserta).`);
  } catch (err) {
    if (err.status === 401) {
      setToken('');
      showAuth(false);
      authErr.textContent = err.message || 'Sesi berakhir. Silakan login ulang.';
    } else {
      showToast(err.message || 'Gagal memuat data peserta.', true);
    }
  } finally {
    btn.disabled = false;
  }
}

// ---- Excel (.xlsx) & CSV export
function buildExportRows(items) {
  const headers = [
    'No', 'Waktu (WIB)', 'Nama', 'Kelas / Asal SMP', 'Email', 'Nomor HP / WA',
    'Status', 'Tipe Peta Minat', 'IPA (%)', 'IPS (%)', '3 Kekuatan Menonjol',
    'Profesi Terpilih', 'Paket Checkout', 'Total Checkout (Rp)', 'No. Pesanan',
    'UTM Source', 'UTM Campaign',
  ];
  const rows = [headers];
  items.forEach((r, idx) => {
    rows.push([
      { v: idx + 1, t: 'n', s: 3 },
      fmtWib(r.created_at),
      r.nama || '',
      r.kelas || '',
      r.email || '',
      { v: r.telepon || '', t: 's', s: 0 },
      STATUS_LABEL[r.status] || r.status || '',
      r.result_label || TYPE_SHORT[r.result_type] || '',
      r.ipa_pct != null ? { v: Number(r.ipa_pct), t: 'n', s: 3 } : '',
      r.ips_pct != null ? { v: Number(r.ips_pct), t: 'n', s: 3 } : '',
      r.top_strengths || '',
      r.profesi || '',
      r.checkout_pkg || '',
      r.checkout_total != null ? { v: Number(r.checkout_total), t: 'n', s: 3 } : '',
      r.checkout_order_id || '',
      r.utm_source || '',
      r.utm_campaign || '',
    ]);
  });
  return rows;
}

function buildSummaryRows(items) {
  let biodata = 0, completed = 0, checkout = 0, st = 0, sh = 0, dd = 0, totalSim = 0;
  for (const r of items) {
    if (r.status === 'biodata') biodata++;
    if (r.status === 'completed' || r.status === 'checkout') completed++;
    if (r.status === 'checkout') { checkout++; totalSim += Number(r.checkout_total || 0); }
    if (r.result_type === 'st') st++;
    if (r.result_type === 'sh') sh++;
    if (r.result_type === 'dd') dd++;
  }
  return [
    ['Metrik', 'Nilai'],
    [{ v: 'Total Peserta', s: 2 }, { v: items.length, t: 'n', s: 3 }],
    [{ v: 'Selesai Tes Minat', s: 2 }, { v: completed, t: 'n', s: 3 }],
    [{ v: 'Hanya Isi Biodata', s: 2 }, { v: biodata, t: 'n', s: 3 }],
    [{ v: 'Simulasi Checkout QRIS', s: 2 }, { v: checkout, t: 'n', s: 3 }],
    [{ v: 'Total Nominal Simulasi (Rp)', s: 2 }, { v: totalSim, t: 'n', s: 3 }],
    [{ v: 'Penjelajah Cara Kerja (IPA)', s: 2 }, { v: st, t: 'n', s: 3 }],
    [{ v: 'Penjelajah Manusia (IPS)', s: 2 }, { v: sh, t: 'n', s: 3 }],
    [{ v: 'Penjelajah Dua Dunia', s: 2 }, { v: dd, t: 'n', s: 3 }],
    [{ v: 'Tanggal Export', s: 2 }, fmtWib(new Date().toISOString())],
  ];
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function exportExcel() {
  const items = getFiltered();
  if (!items.length) { showToast('Tidak ada data untuk di-export.', true); return; }
  const blob = buildXlsxBlob([
    {
      name: 'Data Peserta',
      rows: buildExportRows(items),
      options: { colWidths: [6, 22, 20, 22, 26, 18, 18, 24, 10, 10, 34, 22, 28, 18, 22, 14, 18] },
    },
    {
      name: 'Ringkasan',
      rows: buildSummaryRows(items),
      options: { colWidths: [32, 24], autoFilter: false },
    },
  ]);
  downloadBlob(blob, `data-peserta-tes-minat-${dateStamp()}.xlsx`);
  showToast(`File Excel berhasil diunduh (${items.length} peserta).`);
}

function exportCsv() {
  const items = getFiltered();
  if (!items.length) { showToast('Tidak ada data untuk di-export.', true); return; }
  downloadBlob(buildCsvBlob(buildExportRows(items)), `data-peserta-tes-minat-${dateStamp()}.csv`);
  showToast(`File CSV berhasil diunduh (${items.length} peserta).`);
}

// ---- Modals
function closeModals() {
  $('detailModal').hidden = true;
  $('pwModal').hidden = true;
  $('delModal').hidden = true;
  pendingDeleteId = '';
}

function openDetail(id) {
  const r = allItems.find((x) => x.id === id);
  if (!r) return;
  $('detailTitle').textContent = r.nama || 'Detail Peserta';
  let answersHtml = '<p class="c-sub">Belum menyelesaikan 10 soal.</p>';
  if (r.answers_json) {
    try {
      const arr = JSON.parse(r.answers_json);
      if (Array.isArray(arr) && arr.length) {
        answersHtml = `<ol class="d-ans-list">${QUESTIONS.map((q, i) => {
          const a = arr[i];
          const text = a === 'st' ? q.st : a === 'sh' ? q.sh : a === 'dd' ? BOTH : '-';
          const tag = a === 'st' ? 'IPA' : a === 'sh' ? 'IPS' : a === 'dd' ? 'Dua-duanya' : '-';
          return `<li><strong>${i + 1}. ${esc(q.q)}</strong><span>${esc(text)} <em>(${tag})</em></span></li>`;
        }).join('')}</ol>`;
      }
    } catch { /* ignore */ }
  }
  const waHref = waHrefFromPhone(r.telepon);
  $('detailBody').innerHTML = `
    <dl class="d-grid">
      <div class="d-item"><dt>Nama</dt><dd>${esc(r.nama)}</dd></div>
      <div class="d-item"><dt>Kelas / Asal SMP</dt><dd>${esc(r.kelas || '-')}</dd></div>
      <div class="d-item"><dt>Email</dt><dd><a class="c-mail" href="mailto:${esc(r.email)}">${esc(r.email)}</a></dd></div>
      <div class="d-item"><dt>Nomor HP / WA</dt><dd>${r.telepon ? (waHref ? `<a class="c-wa" href="${esc(waHref)}" target="_blank" rel="noopener">${esc(r.telepon)}</a>` : esc(r.telepon)) : '-'}</dd></div>
      <div class="d-item"><dt>Status</dt><dd>${esc(STATUS_LABEL[r.status] || r.status)}</dd></div>
      <div class="d-item"><dt>Waktu Daftar</dt><dd>${esc(fmtWib(r.created_at))}</dd></div>
      <div class="d-item"><dt>Tipe Peta Minat</dt><dd>${esc(r.result_label || TYPE_SHORT[r.result_type] || '-')}</dd></div>
      <div class="d-item"><dt>Skor IPA / IPS</dt><dd>${r.ipa_pct != null ? `IPA ${r.ipa_pct}% · IPS ${r.ips_pct}%` : '-'}</dd></div>
      <div class="d-item"><dt>3 Kekuatan Menonjol</dt><dd>${esc(r.top_strengths || '-')}</dd></div>
      <div class="d-item"><dt>Profesi Terpilih</dt><dd>${esc(r.profesi || '-')}</dd></div>
      <div class="d-item"><dt>Checkout Simulasi</dt><dd>${r.checkout_pkg ? `${esc(r.checkout_pkg)} (${esc(fmtRp(r.checkout_total))})` : '-'}</dd></div>
      <div class="d-item"><dt>No. Pesanan</dt><dd>${esc(r.checkout_order_id || '-')}</dd></div>
      <div class="d-item"><dt>UTM Source / Medium</dt><dd>${esc([r.utm_source, r.utm_medium].filter(Boolean).join(' / ') || '-')}</dd></div>
      <div class="d-item"><dt>UTM Campaign</dt><dd>${esc(r.utm_campaign || '-')}</dd></div>
    </dl>
    <h3 class="d-sec-title">Rincian 10 Jawaban</h3>
    ${answersHtml}
  `;
  $('detailModal').hidden = false;
  $('detailTitle').focus({ preventScroll: true });
}

function openDelete(id) {
  const r = allItems.find((x) => x.id === id);
  if (!r) return;
  pendingDeleteId = id;
  $('delDesc').textContent = `Data atas nama "${r.nama}" (${r.email}) akan dihapus permanen dari database Cloudflare D1.`;
  $('delModal').hidden = false;
  $('delTitle').focus({ preventScroll: true });
}

// ---- Events
$('authEye').addEventListener('click', () => {
  const show = authPass.type === 'password';
  authPass.type = show ? 'text' : 'password';
  authConfirm.type = show ? 'text' : 'password';
  $('authEye').textContent = show ? 'Sembunyi' : 'Lihat';
});

authForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  authErr.textContent = '';
  const pw = authPass.value;
  if (pw.length < 8) {
    authErr.textContent = 'Password minimal 8 karakter.';
    authPass.focus();
    return;
  }
  if (!configured && pw !== authConfirm.value) {
    authErr.textContent = 'Konfirmasi password tidak cocok.';
    authConfirm.focus();
    return;
  }
  const btn = $('authSubmit');
  btn.disabled = true;
  try {
    const endpoint = configured ? '/api/admin/login' : '/api/admin/setup';
    const data = await api(endpoint, { method: 'POST', body: { password: pw } });
    setToken(data.token);
    configured = true;
    showDashboard();
    await loadSubmissions(true);
    if (endpoint === '/api/admin/setup') showToast('Password admin berhasil dibuat dan disimpan aman.');
  } catch (err) {
    authErr.textContent = err.message || 'Gagal login.';
  } finally {
    btn.disabled = false;
  }
});

$('btnRefresh').addEventListener('click', () => loadSubmissions(false));
$('btnExportXlsx').addEventListener('click', exportExcel);
$('btnExportCsv').addEventListener('click', exportCsv);
$('btnLogout').addEventListener('click', () => {
  setToken('');
  allItems = [];
  showAuth(false);
});
$('btnPw').addEventListener('click', () => {
  $('pwForm').reset();
  $('pwErr').textContent = '';
  $('pwModal').hidden = false;
  $('pwCur').focus({ preventScroll: true });
});

$('pwForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const errEl = $('pwErr');
  errEl.textContent = '';
  const cur = $('pwCur').value;
  const nw = $('pwNew').value;
  const cf = $('pwConf').value;
  if (nw.length < 8) { errEl.textContent = 'Password baru minimal 8 karakter.'; return; }
  if (nw !== cf) { errEl.textContent = 'Konfirmasi password baru tidak cocok.'; return; }
  const btn = $('pwSubmit');
  btn.disabled = true;
  try {
    const data = await api('/api/admin/password', {
      method: 'POST',
      token,
      body: { current_password: cur, new_password: nw },
    });
    setToken(data.token);
    closeModals();
    showToast('Password admin berhasil diperbarui.');
  } catch (err) {
    errEl.textContent = err.message || 'Gagal mengganti password.';
  } finally {
    btn.disabled = false;
  }
});

$('delConfirm').addEventListener('click', async () => {
  if (!pendingDeleteId) return;
  const btn = $('delConfirm');
  btn.disabled = true;
  try {
    await api(`/api/admin/submissions/${encodeURIComponent(pendingDeleteId)}`, { method: 'DELETE', token });
    allItems = allItems.filter((x) => x.id !== pendingDeleteId);
    renderStats(allItems);
    renderTable();
    closeModals();
    showToast('Data peserta berhasil dihapus.');
  } catch (err) {
    showToast(err.message || 'Gagal menghapus data.', true);
  } finally {
    btn.disabled = false;
  }
});

$('fSearch').addEventListener('input', renderTable);
$('fStatus').addEventListener('change', renderTable);
$('fType').addEventListener('change', renderTable);
$('btnResetFilter').addEventListener('click', () => {
  $('fSearch').value = '';
  $('fStatus').value = 'all';
  $('fType').value = 'all';
  renderTable();
});

$('tableBody').addEventListener('click', (e) => {
  const det = e.target.closest('[data-detail]');
  if (det) { openDetail(det.dataset.detail); return; }
  const del = e.target.closest('[data-del]');
  if (del) openDelete(del.dataset.del);
});

document.addEventListener('click', (e) => {
  if (e.target.closest('[data-close-modal]') || e.target.classList.contains('modal-bg')) closeModals();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeModals();
});

// ---- Boot
async function boot() {
  try {
    const st = await api('/api/admin/status');
    configured = !!st.configured;
    if (!configured) {
      setToken('');
      showAuth(true);
      return;
    }
    if (token) {
      showDashboard();
      await loadSubmissions(true);
      return;
    }
    showAuth(false);
  } catch (err) {
    $('authTitle').textContent = 'Server belum merespons';
    $('authSub').textContent = err.message || 'Pastikan koneksi internet aktif lalu muat ulang halaman ini.';
  }
}

boot();
