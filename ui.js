// Utilitats d'interfície: format de números, icones, gràfics SVG, fulls inferiors i avisos.

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// 1234.5 -> "1.234,50 €" (format català, amb punt de milers sempre)
export function eur(v, dec = 2) {
  if (v == null || !isFinite(v)) return '—';
  const neg = v < 0; const a = Math.abs(v);
  const [i, d] = a.toFixed(dec).split('.');
  const ii = i.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return (neg ? '−' : '') + ii + (dec ? ',' + d : '') + ' €';
}
export const eur0 = (v) => eur(v, Math.abs(v) >= 1000 && Number.isInteger(Math.round(v * 100) / 100) ? 0 : 2);
export function pct(v, dec = 1) {
  if (v == null || !isFinite(v)) return '—';
  return (v < 0 ? '−' : '') + Math.abs(v * 100).toFixed(dec).replace('.', ',') + ' %';
}
// "12,40" o "12.40" -> 12.4
export function parseAmount(s) {
  if (typeof s === 'number') return s;
  s = String(s || '').trim().replace(/\s|€/g, '');
  if (!s) return NaN;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  return Number(s);
}
export const numInput = (v) => (v === '' || v == null ? '' : (Number.isInteger(+v) ? String(v) : (+v).toFixed(2)).replace('.', ','));

const P = {
  home: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="3.5" cy="6" r="1"/><circle cx="3.5" cy="12" r="1"/><circle cx="3.5" cy="18" r="1"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  gauge: '<path d="M4 18a8 8 0 1 1 16 0"/><path d="M12 18l4-5"/>',
  pig: '<path d="M4 12a7 6 0 0 1 13-3h2v3l2 1v3h-3l-1 3h-3v-2H9v2H6l-1-3a6 6 0 0 1-1-4z"/><circle cx="15" cy="11" r=".6"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19 12a7 7 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7 7 0 0 0-2-1.2L14 3h-4l-.5 2.6a7 7 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6A7 7 0 0 0 5 12c0 .4 0 .8.1 1.2l-2 1.6 2 3.4 2.4-1a7 7 0 0 0 2 1.2L10 21h4l.5-2.6a7 7 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
  chev: '<path d="M6 9l6 6 6-6"/>',
  right: '<path d="M9 6l6 6-6 6"/>',
  back: '<path d="M15 6l-6 6 6 6"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  cal: '<rect x="3.5" y="5" width="17" height="15" rx="1.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  eq: '<path d="M6 10h12M6 14h12"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  download: '<path d="M12 4v11M7 10l5 5 5-5M4 20h16"/>',
  upload: '<path d="M12 20V9M7 14l5-5 5 5M4 4h16"/>',
  logout: '<path d="M15 4h4v16h-4M10 17l-5-5 5-5M5 12h11"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16v4z"/>',
  check: '<path d="M5 12l5 5 9-10"/>',
};
export function icon(name, size = 22, sw = 1.7) {
  return `<svg class="ic" aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">${P[name] || ''}</svg>`;
}

export const COLORS = { ink: '#16181D', mute: '#5E6470', line: '#E2DED6', green: '#1E5B47', red: '#B4482A', amber: '#A86A12' };
const SERIES = ['#B4482A', '#D07A5C', '#E3A992', '#1E5B47', '#4F8A74', '#8DB7A5', '#A86A12', '#D3A85A', '#5E6470', '#9AA0AA'];
export const serie = (i) => SERIES[i % SERIES.length];

// Barra de progrés
export function bar(frac, color = COLORS.green, h = 6) {
  const w = Math.max(0, Math.min(1, frac || 0)) * 100;
  return `<div class="bar" style="height:${h}px"><span style="width:${w.toFixed(1)}%;background:${color}"></span></div>`;
}

// Gràfic de columnes: ingressos vs despeses per mes
export function chartMonths(ing, des, from, to, labels) {
  const months = []; for (let i = from - 1; i < Math.max(to, from); i++) months.push(i);
  if (!months.length) return '';
  const max = Math.max(1, ...months.map((i) => Math.max(ing[i], des[i])));
  const W = 340, H = 170, pad = 22, gw = (W - 8) / months.length, bw = Math.min(16, gw / 3);
  let g = '';
  months.forEach((i, k) => {
    const x = 4 + k * gw + gw / 2;
    const hi = (ing[i] / max) * (H - pad - 8), hd = (des[i] / max) * (H - pad - 8);
    g += `<rect x="${x - bw - 1}" y="${H - pad - hi}" width="${bw}" height="${hi}" rx="2" fill="${COLORS.green}"><title>${labels[i]} · ingressos ${eur(ing[i])}</title></rect>`;
    g += `<rect x="${x + 1}" y="${H - pad - hd}" width="${bw}" height="${hd}" rx="2" fill="${COLORS.red}"><title>${labels[i]} · despeses ${eur(des[i])}</title></rect>`;
    g += `<text x="${x}" y="${H - 6}" text-anchor="middle" font-size="10" fill="${COLORS.mute}">${labels[i].slice(0, 3)}</text>`;
  });
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Ingressos i despeses per mes"><line x1="0" x2="${W}" y1="${H - pad}" y2="${H - pad}" stroke="${COLORS.line}"/>${g}</svg>
  <div class="legend"><span><i style="background:${COLORS.green}"></i>Ingressos</span><span><i style="background:${COLORS.red}"></i>Despeses</span></div>`;
}

// Línia: estalvi acumulat vs objectiu
export function chartSavings(acum, objectiu, upto, labels, from = 1) {
  const f0 = Math.max(0, Math.min(from - 1, upto - 1)); acum = acum.slice(f0); labels = labels.slice(f0);
  const n = Math.max(1, upto - f0); const vals = acum.slice(0, n);
  const max = Math.max(1, objectiu || 0, ...vals) * 1.08;
  const W = 340, H = 150, pad = 20, step = n > 1 ? (W - 20) / (n - 1) : 0; const x0 = n > 1 ? 10 : W / 2;
  const y = (v) => H - pad - (v / max) * (H - pad - 8);
  const pts = vals.map((v, i) => `${x0 + i * step},${y(v)}`).join(' ');
  let lab = ''; for (let i = 0; i < n; i++) if (n <= 6 || i % 2 === 0 || i === n - 1) lab += `<text x="${x0 + i * step}" y="${H - 4}" text-anchor="middle" font-size="10" fill="${COLORS.mute}">${labels[i].slice(0, 3)}</text>`;
  const obj = objectiu > 0 ? `<line x1="0" x2="${W}" y1="${y(objectiu)}" y2="${y(objectiu)}" stroke="${COLORS.amber}" stroke-dasharray="4 4"/><text x="${W - 2}" y="${y(objectiu) - 5}" text-anchor="end" font-size="10" fill="${COLORS.amber}">Objectiu ${eur0(objectiu)}</text>` : '';
  const dots = vals.map((v, i) => `<circle cx="${x0 + i * step}" cy="${y(v)}" r="3" fill="${COLORS.green}"><title>${labels[i]} · ${eur(v)}</title></circle>`).join('');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Evolució de l'estalvi acumulat">${obj}<polyline points="${pts}" fill="none" stroke="${COLORS.green}" stroke-width="2.2"/>${dots}${lab}</svg>`;
}

// Anell (dònut) de distribució
export function donut(items, size = 132, center = '') {
  const tot = items.reduce((s, x) => s + x.v, 0);
  const r = size / 2 - 10, C = 2 * Math.PI * r; let off = 0, segs = '';
  if (tot > 0) items.forEach((it, i) => {
    const L = (it.v / tot) * C;
    segs += `<circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${it.color || serie(i)}" stroke-width="16" stroke-dasharray="${L} ${C - L}" stroke-dashoffset="${-off}" transform="rotate(-90 ${size / 2} ${size / 2})"><title>${esc(it.label)} · ${eur(it.v)}</title></circle>`;
    off += L;
  });
  return `<div class="donut" style="width:${size}px;height:${size}px"><svg width="${size}" height="${size}" role="img" aria-label="Distribució"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="#ECE8E1" stroke-width="16"/>${segs}</svg><div class="donut-c">${center}</div></div>`;
}

// Anell de progrés
export function ring(frac, size = 150, color = COLORS.green) {
  const r = size / 2 - 10, C = 2 * Math.PI * r, L = Math.max(0, Math.min(1, frac || 0)) * C;
  return `<svg width="${size}" height="${size}" aria-hidden="true"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="#E6E2DA" stroke-width="12"/><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="12" stroke-linecap="round" stroke-dasharray="${L} ${C}" transform="rotate(-90 ${size / 2} ${size / 2})"/></svg>`;
}

// ---------- full inferior (bottom sheet)
let sheetEl = null;
export function openSheet(html, { onMount, title = '' } = {}) {
  closeSheet(true);
  sheetEl = document.createElement('div');
  sheetEl.className = 'sheet-wrap';
  sheetEl.innerHTML = `<div class="sheet-bg" data-close></div><section class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="grab" aria-hidden="true"></div>${html}</section>`;
  document.body.appendChild(sheetEl);
  document.body.classList.add('noscroll');
  requestAnimationFrame(() => sheetEl && sheetEl.classList.add('open'));
  sheetEl.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) closeSheet(); });
  if (onMount) onMount(sheetEl.querySelector('.sheet'));
  return sheetEl.querySelector('.sheet');
}
export function closeSheet(now = false) {
  if (!sheetEl) return;
  const el = sheetEl; sheetEl = null;
  document.body.classList.remove('noscroll');
  if (now) { el.remove(); return; }
  el.classList.remove('open'); setTimeout(() => el.remove(), 220);
}

let toastT = null;
export function toast(msg, kind = '') {
  let t = document.getElementById('toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
  t.className = 'toast show ' + kind; t.textContent = msg;
  clearTimeout(toastT); toastT = setTimeout(() => (t.className = 'toast ' + kind), 2600);
}

export function confirmSheet(text, okLabel = 'Esborrar') {
  return new Promise((res) => {
    openSheet(`<p class="sheet-text">${esc(text)}</p><div class="row-btns"><button class="btn ghost" data-no>Cancel·lar</button><button class="btn danger" data-yes>${esc(okLabel)}</button></div>`, {
      title: 'Confirmar',
      onMount: (s) => {
        s.querySelector('[data-yes]').onclick = () => { closeSheet(); res(true); };
        s.querySelector('[data-no]').onclick = () => { closeSheet(); res(false); };
      },
    });
  });
}
