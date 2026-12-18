// Non-blocking submission tracker: records biodata, Peta Minat results, and simulated checkout to adentify-api (Cloudflare D1).
import { API_BASE } from './config.js?v=2c99297a89';

const SUB_KEY = 'bjst.subId.v1';
const UTM_KEY = 'bjst.utm.v1';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function captureUtm() {
  let saved = {};
  try { saved = JSON.parse(sessionStorage.getItem(UTM_KEY) || '{}') || {}; } catch { saved = {}; }
  const q = new URLSearchParams(location.search);
  const utm = {
    utm_source: q.get('utm_source') || saved.utm_source || '',
    utm_medium: q.get('utm_medium') || saved.utm_medium || '',
    utm_campaign: q.get('utm_campaign') || saved.utm_campaign || '',
    utm_content: q.get('utm_content') || saved.utm_content || '',
  };
  try { sessionStorage.setItem(UTM_KEY, JSON.stringify(utm)); } catch { /* ignore */ }
  return utm;
}

const utmData = captureUtm();

function makeUuid() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

function getSubmissionId() {
  let id = '';
  try { id = sessionStorage.getItem(SUB_KEY) || ''; } catch { id = ''; }
  if (!UUID_RE.test(id)) {
    id = makeUuid();
    try { sessionStorage.setItem(SUB_KEY, id); } catch { /* ignore */ }
  }
  return id;
}

export function resetSubmission() {
  try { sessionStorage.removeItem(SUB_KEY); } catch { /* ignore */ }
}

function postSubmission(payload) {
  if (!API_BASE) return Promise.resolve(null);
  const body = JSON.stringify({
    id: getSubmissionId(),
    ...utmData,
    ...payload,
  });
  return fetch(`${API_BASE}/api/submissions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
    keepalive: true,
  }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
}

export function recordBiodata({ nama, kelas, email, telepon }) {
  if (!nama || !email) return Promise.resolve(null);
  return postSubmission({
    status: 'biodata',
    nama,
    kelas,
    email,
    telepon: telepon || '',
  });
}

export function recordCompleted({ nama, kelas, email, telepon, answers, type, typeName, ipaPct, ipsPct, topStrengths, profesi }) {
  if (!nama || !email) return Promise.resolve(null);
  return postSubmission({
    status: 'completed',
    nama,
    kelas,
    email,
    telepon: telepon || '',
    result_type: type,
    result_label: typeName ? `Penjelajah ${typeName}` : '',
    ipa_pct: ipaPct,
    ips_pct: ipsPct,
    top_strengths: topStrengths,
    profesi: profesi || '',
    answers,
  });
}

export function recordCheckout({ nama, kelas, email, telepon, pkgName, total, orderId }) {
  if (!nama || !email) return Promise.resolve(null);
  return postSubmission({
    status: 'checkout',
    nama,
    kelas: kelas || '',
    email,
    telepon: telepon || '',
    checkout_pkg: pkgName,
    checkout_total: total,
    checkout_order_id: orderId,
  });
}
