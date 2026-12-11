import { store, cloudEnabled } from './store.js';
import { MESOS, DEFAULT_PROFILE, computeYear, pressupost, monthView, carryOver, tipus, ESTAT_TXT, budgetFor, hasMonthBudget, proposeBudget } from './calc.js';
import { finReport } from './report.js';
import { esc, eur, eur0, pct, parseAmount, numInput, icon, bar, chartMonths, chartSavings, donut, ring, serie, COLORS, openSheet, closeSheet, toast, confirmSheet } from './ui.js';

const $ = (s, el = document) => el.querySelector(s);
const today = () => (window.__TODAY ? new Date(window.__TODAY) : new Date());
const ui = { year: null, period: null, route: 'inici', mov: { q: '', type: 'tots', cat: '', month: '' } };

// ---------------------------------------------------------------- arrencada
async function boot() {
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('./sw.js').catch(() => {});
  store.onChange(() => render());
  window.addEventListener('hashchange', () => { ui.route = routeName(); if (ui.route !== 'editar-pressupost') ui.presMode = null; render(); window.scrollTo(0, 0); });
  document.addEventListener('click', onClick);
  try {
    if (cloudEnabled) {
      const u = await store.session();
      if (!u) return renderLogin();
    }
    await store.load();
  } catch (e) {
    if (!store.state.profile) return renderFatal(e);
    toast('Sense connexió: es mostren les dades guardades', 'warn');
  }
  start();
}
function start() {
  if (!store.state.profile) return renderWelcome();
  const ys = years();
  const saved = +localStorage.getItem('cf-year');
  ui.year = ys.includes(saved) ? saved : ys.includes(today().getFullYear()) ? today().getFullYear() : ys[ys.length - 1];
  ui.period = ui.year === today().getFullYear() ? today().getMonth() + 1 : 'any';
  ui.route = routeName();
  render();
}
const years = () => Object.keys(store.state.years).map(Number).sort((a, b) => a - b);
const routeName = () => (location.hash.replace(/^#\/?/, '') || 'inici').split('?')[0];
const C = () => computeYear(store.state, ui.year, today());
const P = () => store.state.profile;
const periodLabel = (p = ui.period) => (p === 'any' ? 'Any ' + ui.year : MESOS[p - 1] + ' ' + ui.year);
const tone = (v) => (v >= P().llindar_verd ? 'good' : v >= P().llindar_taronja ? 'warn' : 'bad');

// ---------------------------------------------------------------- shell
const TABS = [['inici', 'home', 'Inici'], ['moviments', 'list', 'Moviments'], null, ['informe', 'chart', 'Informe'], ['pressupost', 'gauge', 'Pressupost'], ['estalvis', 'pig', 'Estalvis']];
function shell(body, active) {
  const tabs = TABS.map((t) => {
    if (!t) return `<button class="fab" data-act="new-mov" aria-label="Afegir moviment">${icon('plus', 26, 2)}</button>`;
    const on = t[0] === active;
    return `<a href="#/${t[0]}" class="tab${on ? ' on' : ''}"${on ? ' aria-current="page"' : ''}>${icon(t[1], 22, on ? 2 : 1.7)}<span>${t[2]}</span></a>`;
  }).join('');
  return `<main id="view" class="view">${body}</main><nav class="tabs" aria-label="Navegació principal">${tabs}</nav>`;
}
function render() {
  if (!store.state.profile || ui.year == null) return;
  const r = ui.route;
  const map = { inici: [vInici, 'inici'], moviments: [vMoviments, 'moviments'], pressupost: [vPressupost, 'pressupost'], estalvis: [vEstalvis, 'estalvis'], informe: [vInforme, 'informe'], mes: [vMes, ''], inversions: [vInversions, ''], dades: [vDades, ''], categories: [vCategories, ''], 'editar-pressupost': [vEditPres, ''], ajustos: [vAjustos, ''], copia: [vCopia, ''] };
  const [fn, tab] = map[r] || map.inici;
  const focus = document.activeElement?.id;
  const pos = document.activeElement?.selectionStart;
  $('#app').innerHTML = shell(fn(), tab);
  if (focus && document.getElementById(focus)) { const el = document.getElementById(focus); el.focus(); try { el.setSelectionRange(pos, pos); } catch (e) {} }
  bindView(r);
}
const back = (href, label) => `<a class="back" href="${href}">${icon('back', 20)}<span>${label}</span></a>`;

// ---------------------------------------------------------------- INICI
function vInici() {
  const c = C();
  const head = `<header class="top"><button class="pill" data-act="period">${periodLabel()} ${icon('chev', 16)}</button>
    <a class="iconbtn" href="#/mes" aria-label="Més opcions">${icon('gear', 22)}</a></header>
    <p class="lbl">Saldo del compte</p><p class="hero num">${eur(c.saldo)}</p>
    <p class="sub">Patrimoni ${eur(c.patrimoni)} · compte, estalvis i cartera</p>
    <p class="sub small">${c.ultMes === 0 ? 'Encara sense moviments' : 'Dades fins al mes de ' + MESOS[c.ultMes - 1].toLowerCase()}</p>`;
  return head + (ui.period === 'any' ? iniciAny(c) : iniciMes(c));
}
function strip(a, b, c3, labels = ['Ingressos', 'Despeses', 'Sobrant']) {
  return `<div class="strip"><div><p class="lbl">${labels[0]}</p><p class="num v good">${eur(a)}</p></div><div><p class="lbl">${labels[1]}</p><p class="num v bad">${eur(b)}</p></div><div><p class="lbl">${labels[2]}</p><p class="num v">${eur(c3)}</p></div></div>`;
}
function objectiuBlock(c) {
  if (!(c.objectiu > 0)) return `<a class="block link" href="#/dades"><span class="h2">Objectiu d'estalvi</span><p class="sub">Defineix l'objectiu a Dades de partida ${icon('right', 14)}</p></a>`;
  return `<a class="block link" href="#/estalvis"><div class="between"><span class="h2">Objectiu d'estalvi</span><span class="num b">${pct(c.pctObjectiu, 0)}</span></div>
    <div class="mt10">${bar(c.pctObjectiu, COLORS.green, 8)}</div><p class="sub small mt8">${eur0(c.estAcum)} de ${eur0(c.objectiu)} · ${c.estAcum >= c.objectiu ? 'objectiu assolit' : 'en falten ' + eur0(c.objectiu - c.estAcum)}</p></a>`;
}
function catBars(items, total, color0) {
  if (!items.length) return `<p class="empty">Encara no hi ha moviments en aquest període.</p>`;
  const max = Math.max(...items.map((x) => x.v));
  return `<ul class="catbars">${items.map((x, i) => `<li class="catlink" data-act="cat-movs" data-cat="${esc(x.cat)}" role="button" tabindex="0"><div class="between"><span>${esc(x.cat)} <span class="mute small">›</span></span><span class="num b">${eur(x.v)}</span></div>
    ${bar(x.v / max, color0 === 'green' ? ['#1E5B47', '#4F8A74', '#8DB7A5'][Math.min(i, 2)] : ['#B4482A', '#D07A5C', '#E3A992'][Math.min(i, 2)])}
    ${x.extra ? `<p class="sub small">${x.extra}</p>` : ''}</li>`).join('')}</ul>`;
}
function iniciAny(c) {
  const t = tone(c.pctEstalvi);
  const kpi = (l, v, s = '') => `<div class="kpi"><p class="lbl">${l}</p><p class="num kv">${v}</p>${s ? `<p class="sub small">${s}</p>` : ''}</div>`;
  const desItems = c.rankDesAny.map((x) => ({ cat: x.cat, v: x.anual, extra: `${pct(x.pctDes, 0)} de les despeses · ${pct(x.pctIng, 0)} dels ingressos` }));
  const ingItems = c.rankIng.map((x) => ({ cat: x.cat, v: x.anual, extra: `${pct(x.pctIng, 0)} dels ingressos` }));
  const comp = [{ label: 'Compte', v: Math.max(c.saldo, 0), color: '#16181D' }, { label: 'Estalvis', v: Math.max(c.estAcum, 0), color: COLORS.green }, { label: 'Cartera', v: Math.max(c.valCartera, 0), color: COLORS.amber }];
  const compTot = comp.reduce((s, x) => s + x.v, 0) || 1;
  return `${strip(c.totalIng, c.totalDes, c.sobrant)}
  <div class="status ${t}"><span class="dot"></span><p><b>${pct(c.pctEstalvi)} d'estalvi.</b> Les despeses són el ${pct(c.despIngr, 0)} dels ingressos.</p></div>
  <div class="kpis">
    ${kpi('Despesa mitjana mensual', eur(c.despMitjana), `Calculada sobre ${c.nMesos} ${c.nMesos === 1 ? 'mes' : 'mesos'}`)}
    ${kpi('Ingressos mitjans', eur(c.ingMitjana), 'Per mes')}
    ${kpi("Capacitat d'estalvi", eur(c.capacitat), 'Mitjana mensual disponible')}
    ${kpi('Mes amb més despesa', c.mesMax || '—', c.mesMax ? eur(c.mesMaxImport) : '')}
    ${kpi('Categoria amb més despesa', esc(c.catMax || '—'), c.catMax ? eur(c.catMaxImport) : '')}
    ${kpi('Pressupostos superats', String(c.superades), c.superades === 1 ? 'categoria aquest any' : 'categories aquest any')}
  </div>
  <section class="block"><h2 class="h2">Ingressos i despeses per mes</h2>${chartMonths(c.ing, c.des, c.iniMes, c.ultMes, MESOS)}</section>
  <section class="block"><h2 class="h2">D'on venen els diners</h2>${catBars(ingItems, c.totalIng, 'green')}</section>
  <section class="block"><div class="between"><h2 class="h2">On van els diners</h2><a class="lnk" href="#/pressupost">Pressupost</a></div>
    ${desItems.length ? `<div class="donutrow">${donut(desItems.map((x, i) => ({ label: x.cat, v: x.v, color: serie(i) })), 120, `<span class="num b">${eur0(c.totalDes)}</span><span class="sub small">despeses</span>`)}
    <ul class="legendlist">${desItems.slice(0, 6).map((x, i) => `<li><i style="background:${serie(i)}"></i>${esc(x.cat)}</li>`).join('')}</ul></div>` : ''}
    ${catBars(desItems, c.totalDes, 'red')}</section>
  <section class="block"><h2 class="h2">Estalvi acumulat</h2>${chartSavings(c.acumMes, c.objectiu, Math.max(c.ultMes, 1), MESOS, c.iniMes)}</section>
  ${objectiuBlock(c)}
  <section class="block"><h2 class="h2">Patrimoni</h2><div class="stack">${comp.map((x) => `<span style="width:${(x.v / compTot) * 100}%;background:${x.color}"></span>`).join('')}</div>
    <ul class="rows">${comp.map((x, i) => `<li><span><i class="sq" style="background:${x.color}"></i>${x.label}</span><span class="num">${eur([c.saldo, c.estAcum, c.valCartera][i])}</span></li>`).join('')}
    <li class="tot"><span>Total</span><span class="num">${eur(c.patrimoni)}</span></li></ul>
    <p class="sub small">Inversions realitzades: ${eur(c.totalInvertit)}</p></section>`;
}
const ESTAT_MES = { buit: ['neutral', 'Sense dades.', 'Encara no hi ha moviments aquest mes.'], alerta: ['bad', 'Alerta.', 'Les despeses superen els ingressos.'], atencio: ['warn', 'Atenció.', 'Has superat el pressupost mensual.'], ok: ['good', 'Mes sota control.', ''] };
function iniciMes(c) {
  const v = monthView(c, ui.period, P().avis_pres);
  const [t, a, b] = ESTAT_MES[v.estat];
  const extra = v.estat === 'ok' ? `Estalvies el ${pct(v.pct)} del que ingresses.` : b;
  const desItems = v.pres.filter((r) => r.real > 0).sort((x, y) => y.real - x.real || x.idx - y.idx).map((r) => ({ cat: r.cat, v: r.real, extra: `${pct(r.pctTotal, 0)} del total${r.budget > 0 ? ` · ${pct(r.pct, 0)} del pressupost (${ESTAT_TXT[r.estat].toLowerCase()})` : ''}` }));
  const ingItems = v.ingCats.map((x) => ({ cat: x.cat, v: x.v }));
  const trend = (tr, good) => (tr == null ? '—' : `<span class="tr ${tr === 'eq' ? '' : (tr === 'up') === good ? 'good' : 'bad'}">${icon(tr, 14, 2)}</span>`);
  return `${strip(v.ing, v.des, v.est, ['Ingressos', 'Despeses', 'Estalvi'])}
  <div class="status ${t}"><span class="dot"></span><p><b>${a}</b> ${extra}</p></div>
  <div class="trio">
    <div><p class="lbl">Pressupost</p><p class="num kv">${v.budgetTotal ? eur(v.budgetTotal) : '—'}</p></div>
    <div><p class="lbl">Disponible</p><p class="num kv ${v.disponible != null && v.disponible < 0 ? 'bad' : ''}">${v.disponible == null ? '<a class="lnk" href="#/pressupost">Defineix-lo</a>' : eur(v.disponible)}</p></div>
    <div><p class="lbl">A estalvis</p><p class="num kv">${eur(v.aport)}</p></div>
  </div>
  <section class="block"><div class="between"><h2 class="h2">On van els diners</h2><a class="lnk" href="#/pressupost">Pressupost</a></div>${catBars(desItems, v.des, 'red')}</section>
  <section class="block"><h2 class="h2">D'on venen els diners</h2>${catBars(ingItems, v.ing, 'green')}</section>
  <section class="block"><h2 class="h2">Comparació amb mesos anteriors</h2>
    <div class="tablewrap"><table class="tbl"><thead><tr><th></th><th>Aquest mes</th><th>Mes ant.</th><th>Mitjana</th><th></th></tr></thead><tbody>
    ${v.comparacio.map((r, k) => `<tr><th scope="row">${r.label}</th><td class="num">${eur(r.cur)}</td><td class="num mute">${r.prev == null ? '—' : eur(r.prev)}</td><td class="num mute">${r.avg == null ? '—' : eur(r.avg)}</td><td>${trend(r.trend, k !== 1)}<span class="small mute">${r.var == null ? '' : ' ' + pct(r.var, 0)}</span></td></tr>`).join('')}
    </tbody></table></div><p class="sub small">La mitjana compta els mesos des de l'inici del control.</p></section>
  ${objectiuBlock(c)}`;
}

// Toca una categoria (On van / D'on venen els diners): els seus moviments del període, amb el total i, si és un mes, el pressupost.
function catMovsSheet(cat) {
  const per = ui.period;
  const list = store.state.movements.filter((m) => m.year === ui.year && m.category === cat && (per === 'any' || m.month === per))
    .sort((a, b) => new Date(sortKey(b)) - new Date(sortKey(a)));
  const total = list.reduce((s, m) => s + m.amount, 0);
  const isDes = tipus(cat, P()) === 'Despesa';
  const budget = isDes && per !== 'any' ? budgetFor(store.state, ui.year, per, cat) : 0;
  openSheet(`<header class="sheet-h"><button class="iconbtn" data-close aria-label="Tancar">${icon('x', 22)}</button><h2>${esc(cat)}</h2><span style="width:44px"></span></header>
    <p class="sub center">${periodLabel()} · ${list.length} ${list.length === 1 ? 'moviment' : 'moviments'}</p>
    <p class="num big center">${eur(total)}</p>
    ${budget > 0 ? `<div class="mt8">${bar(total / budget, total > budget ? COLORS.red : total / budget >= P().avis_pres ? COLORS.amber : COLORS.green)}</div>
      <p class="sub small center mt6">${pct(total / budget, 0)} del pressupost de ${eur(budget)} · ${total <= budget ? 'queden ' + eur(budget - total) : 'excés de ' + eur(total - budget)}</p>` : ''}
    <ul class="movs mt12">${list.map(movRow).join('') || '<li><p class="empty">Cap moviment.</p></li>'}</ul>
    <p class="sub small mt8">Toca un moviment per editar-lo.</p>`, { title: cat });
}

// ---------------------------------------------------------------- INFORME
function vInforme() {
  const r = finReport(store.state, today());
  const tone = { superat: 'bad', risc: 'warn', sense: 'warn', ok: 'good' };
  const label = { superat: 'Superat', risc: 'En risc', sense: 'Sense pressupost', ok: 'Bé' };
  const card = (t, title, text) => `<div class="status ${t} mt12"><span class="dot"></span><p><b>${title}.</b> ${esc(text)}</p></div>`;
  const vsWeek = r.week.prevSpent > 0 ? ` (la setmana passada, al mateix punt: ${eur(r.week.prevSpent)})` : '';
  return `<h1 class="h1">Informe d'avui</h1>
  <p class="sub">${MESOS[today().getMonth()]} · dia ${r.dayOfMonth} de ${r.daysInMonth} · queden ${r.daysLeft} dies</p>
  ${card('neutral', 'Diagnòstic', r.diagnosi)}
  ${card(/^Cap desviació/.test(r.alerta) ? 'good' : 'bad', 'Alerta', r.alerta)}
  ${card('warn', 'Oportunitat', r.oportunitat)}
  ${card('good', 'Objectiu de demà', r.objectiu)}
  <div class="strip mt16"><div><p class="lbl">Avui</p><p class="num v bad">${eur(r.day.spent)}</p></div><div><p class="lbl">Setmana</p><p class="num v bad">${eur(r.week.spent)}</p></div><div><p class="lbl">Mes</p><p class="num v bad">${eur(r.month.des)}</p></div></div>
  <p class="sub small">Aquesta setmana${vsWeek}.${r.month.prevSame != null ? ` El mes passat, fins al dia ${r.dayOfMonth}: ${eur(r.month.prevSame)}.` : ''}</p>
  ${r.payday ? `<section class="block"><h2 class="h2">Fins al cobrament</h2><p class="sub">${r.payday.late ? `El cobrament del ${r.payday.date.slice(8)}/${+r.payday.date.slice(5, 7)} encara no està apuntat.` : `Falten ${r.payday.daysUntil} dies (${+r.payday.date.slice(8)}/${+r.payday.date.slice(5, 7)}). Saldo ${eur(r.saldo)}, dia a dia previst ${eur(r.payday.need)}, màxim ${eur(r.payday.perDay)} per dia.`}</p></section>` : ''}
  <section class="block"><h2 class="h2">Pressupost per categoria</h2>
    ${r.cats.length ? `<ul class="plist">${r.cats.map((x) => `<li><div class="prow"><div class="between"><span class="c">${esc(x.cat)}</span><span class="num small"><b>${eur(x.spent)}</b> <span class="mute">/ ${x.budget > 0 ? eur(x.budget) : 'sense límit'}</span></span></div>
      ${x.budget > 0 ? `<div class="mt8">${bar(Math.min(x.spent / x.budget, 1), x.state === 'superat' ? COLORS.red : x.state === 'risc' ? COLORS.amber : COLORS.green)}</div>` : ''}
      <div class="between small mute mt6"><span class="est ${tone[x.state]}">${label[x.state]}</span><span>previsió ${eur(x.forecast)}</span></div></div></li>`).join('')}</ul>` : '<p class="empty">Encara no hi ha despeses aquest mes.</p>'}
    <p class="sub small">La previsió estira el ritme del dia a dia fins a final de mes. Les quotes fixes i les despeses puntuals no s'estiren.</p></section>
  ${r.big.length ? `<section class="block"><h2 class="h2">Despeses grans del mes</h2><ul class="rows">${r.big.slice(0, 5).map((x) => `<li><span>${esc(x.concept)} <span class="mute small">· ${esc(x.cat)}</span></span><span class="num">${eur(x.amount)}</span></li>`).join('')}</ul></section>` : ''}
  ${r.repeated.length ? `<section class="block"><h2 class="h2">Despeses que es repeteixen (30 dies)</h2><ul class="rows">${r.repeated.map((x) => `<li><span>${esc(x.concept)} <span class="mute small">· ${x.n} vegades</span></span><span class="num">${eur(x.total)}</span></li>`).join('')}</ul></section>` : ''}
  ${r.missing.length ? `<section class="block"><h2 class="h2">Què falta</h2><ul class="rows">${r.missing.map((x) => `<li><span class="sub small">${esc(x)}</span></li>`).join('')}</ul></section>` : ''}`;
}

// ---------------------------------------------------------------- MOVIMENTS
function vMoviments() {
  const f = ui.mov, p = P();
  let list = store.state.movements.filter((m) => m.year === ui.year);
  if (f.type !== 'tots') list = list.filter((m) => tipus(m.category, p) === (f.type === 'ing' ? 'Ingrés' : 'Despesa'));
  if (f.cat) list = list.filter((m) => m.category === f.cat);
  if (f.month) list = list.filter((m) => m.month === +f.month);
  if (f.q) { const q = norm(f.q); list = list.filter((m) => norm(m.concept + ' ' + m.category).includes(q)); }
  let ti = 0, td = 0; list.forEach((m) => { const t = tipus(m.category, p); if (t === 'Ingrés') ti += m.amount; else if (t === 'Despesa') td += m.amount; });
  const groups = {}; list.forEach((m) => (groups[m.month] ||= []).push(m));
  const months = Object.keys(groups).map(Number).sort((a, b) => b - a);
  const chip = (v, l) => `<button class="chip${f.type === v ? ' on' : ''}" data-act="mov-type" data-v="${v}">${l}</button>`;
  const allCats = [...p.cat_ing, ...p.cat_des];
  const rows = months.map((m) => {
    const ms = groups[m].sort((a, b) => new Date(sortKey(b)) - new Date(sortKey(a)));
    return `<div class="grouph"><span class="lbl ink">${MESOS[m - 1]} ${ui.year}</span><span class="sub small">${ms.length} ${ms.length === 1 ? 'moviment' : 'moviments'}</span></div>
    <ul class="movs">${ms.map(movRow).join('')}</ul>`;
  }).join('');
  return `<h1 class="h1">Moviments</h1>
  <label class="search">${icon('search', 18)}<span class="sr">Cercar</span><input id="q" type="search" placeholder="Cerca per concepte o categoria" value="${esc(f.q)}" autocomplete="off"></label>
  <div class="chips">${chip('tots', 'Tots')}${chip('ing', 'Ingressos')}${chip('des', 'Despeses')}</div>
  <div class="selects">
    <label class="sel"><span class="sr">Categoria</span><select id="fcat"><option value="">Categories</option>${allCats.map((c) => `<option${c === f.cat ? ' selected' : ''}>${esc(c)}</option>`).join('')}</select>${icon('chev', 14)}</label>
    <label class="sel"><span class="sr">Mes</span><select id="fmonth"><option value="">Mesos</option>${MESOS.map((m, i) => `<option value="${i + 1}"${+f.month === i + 1 ? ' selected' : ''}>${m}</option>`).join('')}</select>${icon('chev', 14)}</label>
  </div>
  <div class="strip compact"><div><p class="lbl">Ingressos</p><p class="num v good">${eur(ti)}</p></div><div><p class="lbl">Despeses</p><p class="num v bad">${eur(td)}</p></div><div><p class="lbl">Sobrant</p><p class="num v">${eur(ti - td)}</p></div></div>
  ${rows || `<p class="empty">${store.state.movements.some((m) => m.year === ui.year) ? 'Cap moviment coincideix amb la cerca.' : 'Encara no has apuntat cap moviment. Toca el botó + per començar.'}</p>`}
  ${list.length ? '<p class="sub small mt12">Toca un moviment per editar-lo o esborrar-lo.</p>' : ''}`;
}
const DIES = ['dg.', 'dl.', 'dt.', 'dc.', 'dj.', 'dv.', 'ds.'];
const MES_CURT = ['gen.', 'febr.', 'març', 'abr.', 'maig', 'juny', 'jul.', 'ag.', 'set.', 'oct.', 'nov.', 'des.'];
const pad2 = (x) => String(x).padStart(2, '0');
function fmtWhen(iso) { const d = new Date(iso); return `${DIES[d.getDay()]} ${d.getDate()} ${MES_CURT[d.getMonth()]} · ${pad2(d.getHours())}:${pad2(d.getMinutes())}`; }
const sortKey = (m) => m.occurred_at || m.created_at || '';
const localDate = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const localTime = (d) => `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
const norm = (s) => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
function movRow(m) {
  const t = tipus(m.category, P());
  const inc = t === 'Ingrés';
  return `<li><button class="mov" data-act="edit-mov" data-id="${m.id}">
    <span class="av ${inc ? 'g' : t ? 'r' : 'n'}" aria-hidden="true">${esc((m.category || '?')[0])}</span>
    <span class="mt"><span class="c">${esc(m.concept)}</span><span class="s">${esc(m.category)}${t ? '' : ' · categoria desconeguda'}</span><span class="s when">${m.occurred_at ? fmtWhen(m.occurred_at) : 'Sense data'}</span></span>
    <span class="num amt ${inc ? 'good' : ''}">${inc ? '+' : '−'}${eur(m.amount)}</span></button></li>`;
}
function movForm(m) {
  const p = P();
  const isEdit = !!m;
  const curMonth = ui.year === today().getFullYear() ? today().getMonth() + 1 : ui.period === 'any' ? 1 : ui.period;
  const st = { type: m ? (tipus(m.category, p) === 'Ingrés' ? 'ing' : 'des') : 'des', cat: m?.category || '', month: m?.month || (ui.period !== 'any' && ui.year !== today().getFullYear() ? ui.period : curMonth) };
  const cats = () => (st.type === 'ing' ? p.cat_ing : p.cat_des);
  let dDate = '', dTime = '';
  if (m?.occurred_at) { const d = new Date(m.occurred_at); dDate = localDate(d); dTime = localTime(d); }
  else if (!m) { const n = today(); const d = ui.year === n.getFullYear() ? n : new Date(ui.year, st.month - 1, 1, n.getHours(), n.getMinutes()); dDate = localDate(d); dTime = localTime(d); }
  const html = `<header class="sheet-h"><button class="iconbtn" data-close aria-label="Tancar">${icon('x', 22)}</button><h2>${isEdit ? 'Editar moviment' : 'Nou moviment'}</h2><span style="width:44px"></span></header>
  <div class="seg" role="group" aria-label="Tipus"><button type="button" data-t="des">Despesa</button><button type="button" data-t="ing">Ingrés</button></div>
  <label class="lbl center mt20" for="f-amt">Import</label>
  <div class="amount"><input id="f-amt" inputmode="decimal" autocomplete="off" placeholder="0,00" value="${m ? numInput(m.amount) : ''}"><span>€</span></div>
  <label class="lbl mt16" for="f-con">Concepte</label>
  <input id="f-con" class="inp" autocomplete="off" maxlength="80" placeholder="Ex.: Dinar uni" value="${esc(m?.concept || '')}">
  <p class="lbl mt16">Categoria</p><div class="chips wrap" id="f-cats"></div>
  <div class="dt mt16"><label><span class="lbl">Dia</span><input id="f-date" type="date" class="inp" value="${dDate}"></label><label><span class="lbl">Hora</span><input id="f-time" type="time" class="inp" value="${dTime}"></label></div>
  ${isEdit && !m.occurred_at ? `<p class="sub small">Aquest moviment no tenia data (és de ${MESOS[m.month - 1].toLowerCase()} ${m.year}). Si n'hi poses una, el mes s'actualitzarà.</p>` : ''}
  <p class="err" id="f-err" role="alert"></p>
  <div class="row-btns">${isEdit ? `<button class="btn ghost danger-t" data-del>${icon('trash', 18)} Esborrar</button>` : ''}<button class="btn primary" data-save>${isEdit ? 'Desar canvis' : 'Desar moviment'}</button></div>`;
  openSheet(html, {
    title: isEdit ? 'Editar moviment' : 'Nou moviment',
    onMount: (s) => {
      const paint = () => {
        s.querySelectorAll('.seg button').forEach((b) => { const on = b.dataset.t === st.type; b.classList.toggle('on', on); b.classList.toggle('ing', on && st.type === 'ing'); b.setAttribute('aria-pressed', on); });
        const list = cats();
        if (st.cat && !list.includes(st.cat) && !(m && m.category === st.cat)) st.cat = '';
        $('#f-cats', s).innerHTML = list.map((c) => `<button type="button" class="chip${c === st.cat ? ' on' : ''}" data-c="${esc(c)}" aria-pressed="${c === st.cat}">${esc(c)}</button>`).join('');
      };
      paint();
      s.querySelector('.seg').onclick = (e) => { const b = e.target.closest('[data-t]'); if (b) { st.type = b.dataset.t; paint(); } };
      $('#f-cats', s).onclick = (e) => { const b = e.target.closest('[data-c]'); if (b) { st.cat = b.dataset.c; paint(); } };
      if (!isEdit) setTimeout(() => $('#f-amt', s).focus(), 250);
      s.querySelector('[data-save]').onclick = async () => {
        const amount = parseAmount($('#f-amt', s).value), concept = $('#f-con', s).value.trim();
        const ds = $('#f-date', s).value, ts = $('#f-time', s).value || '12:00';
        const when = ds ? new Date(`${ds}T${ts}`) : null;
        let err = !(amount > 0) ? "Escriu un import més gran que 0." : !concept ? 'Escriu el concepte.' : !st.cat ? 'Tria una categoria.' : '';
        if (!err && !when && !isEdit) err = 'Posa el dia del moviment.';
        if (!err && when && isNaN(when)) err = 'La data no és vàlida.';
        if (!err && when && !store.state.years[when.getFullYear()]) err = `L'any ${when.getFullYear()} encara no existeix. Crea'l primer a Més.`;
        if (err) { $('#f-err', s).textContent = err; return; }
        const data = { year: when ? when.getFullYear() : m.year, month: when ? when.getMonth() + 1 : m.month, occurred_at: when ? when.toISOString() : null, concept, category: st.cat, amount: Math.round(amount * 100) / 100 };
        if (data.year !== ui.year) toast(`Desat a l'any ${data.year}`);
        await guard(isEdit ? store.updateMovement(m.id, data) : store.addMovement(data), isEdit ? 'Canvis desats' : 'Moviment desat');
      };
      const del = s.querySelector('[data-del]');
      if (del) del.onclick = async () => { closeSheet(true); if (await confirmSheet(`Vols esborrar «${m.concept}» (${eur(m.amount)})?`)) guard(store.deleteMovement(m.id), 'Moviment esborrat'); };
    },
  });
}
async function guard(promise, okMsg) {
  try { await promise; closeSheet(); if (okMsg) toast(okMsg); return true; }
  catch (e) { toast('No s\'ha pogut desar: ' + (e.message || 'error'), 'bad'); return false; }
}

// ---------------------------------------------------------------- PRESSUPOST
function vPressupost() {
  const c = C(), p = P();
  const per = ui.period;
  const pr = pressupost(c, per, p.avis_pres);
  const disp = pr.totBudget - pr.totReal;
  const used = pr.totBudget > 0 ? pr.totReal / pr.totBudget : 0;
  const col = { ok: COLORS.green, limit: COLORS.amber, superat: COLORS.red, sense: COLORS.red, buit: COLORS.line };
  const active = pr.rows.filter((r) => r.monthly > 0 || r.real > 0);
  const zero = pr.rows.filter((r) => !(r.monthly > 0) && !(r.real > 0));
  const row = (r) => `<li><button class="prow" data-act="edit-budget" data-cat="${esc(r.cat)}">
    <div class="between"><span class="c">${esc(r.cat)}</span><span class="num small"><b>${eur(r.real)}</b> <span class="mute">/ ${r.budget > 0 ? eur(r.budget) : 'sense límit'}</span></span></div>
    <div class="mt8">${bar(r.pct ?? (r.real > 0 ? 1 : 0), col[r.estat])}</div>
    <div class="between small mute mt6"><span class="est ${r.estat}">${ESTAT_TXT[r.estat]}${r.diff != null ? ` · ${r.diff >= 0 ? 'queden ' + eur(r.diff) : 'excés de ' + eur(-r.diff)}` : ''}</span><span>${r.pct != null ? pct(r.pct, 0) : ''}</span></div></button></li>`;
  return `<div class="between mb16"><h1 class="h1 m0">Pressupost</h1><span class="hbtns"><a class="pill sm" href="#/editar-pressupost">${icon('edit', 16)} Editar</a><button class="pill sm" data-act="period">${per === 'any' ? 'Any complet' : MESOS[per - 1]} ${icon('chev', 14)}</button></span></div>
  <div class="dark">
    <p class="lbl">${pr.totBudget > 0 ? 'Diners disponibles' : 'Pressupost'}</p>
    <p class="num big">${pr.totBudget > 0 ? eur(disp) : 'Sense definir'}</p>
    ${pr.totBudget > 0 ? `<div class="bar dk"><span style="width:${Math.min(used, 1) * 100}%;background:${used > 1 ? '#F08A6C' : used >= p.avis_pres ? '#E5B567' : '#7FC3A6'}"></span></div>
    <p class="sub">${eur(pr.totReal)} gastats de ${eur(pr.totBudget)} · ${pct(used, 0)}</p>` : '<p class="sub">Toca una categoria per posar-li un límit mensual.</p>'}
    ${per === 'any' ? `<p class="sub small">Pressupost acumulat de ${c.nMesos} ${c.nMesos === 1 ? 'mes' : 'mesos'} (des de ${MESOS[c.iniMes - 1].toLowerCase()})</p>` : ''}
  </div>
  ${c.superades ? `<div class="status bad mt12"><span class="dot"></span><p><b>${c.superades} ${c.superades === 1 ? 'categoria ha' : 'categories han'} superat</b> el pressupost acumulat de l'any.</p></div>` : ''}
  ${per !== 'any' && hasMonthBudget(store.state, ui.year, per) ? `<p class="sub small mt12">${MESOS[per - 1]} té pressupost propi. <a class="lnk" href="#/editar-pressupost">Canvia'l</a></p>` : ''}
  <ul class="plist">${active.map(row).join('')}</ul>
  ${zero.length ? `<details class="more"><summary>${zero.length} categories sense pressupost ${icon('chev', 14)}</summary><ul class="plist">${zero.map(row).join('')}</ul></details>` : ''}
  <p class="sub small mt12">Verd fins al ${pct(p.avis_pres, 0)}, taronja a partir del ${pct(p.avis_pres, 0)} i vermell quan se supera. El límit que poses és mensual.</p>`;
}
// Mes que s'edita: el del període triat, o el mes actual si mires l'any.
const presMonth = () => (ui.period !== 'any' ? ui.period : ui.year === today().getFullYear() ? today().getMonth() + 1 : null);
function vEditPres() {
  const p = P(), m = presMonth();
  if (ui.presMode == null) ui.presMode = m && hasMonthBudget(store.state, ui.year, m) ? 'mes' : 'any';
  const monthMode = ui.presMode === 'mes' && m;
  const b = monthMode ? Object.fromEntries(p.cat_des.map((c) => [c, budgetFor(store.state, ui.year, m, c)])) : store.state.budgets[ui.year] || {};
  const tot = p.cat_des.reduce((s2, c) => s2 + (+b[c] || 0), 0);
  const own = m && hasMonthBudget(store.state, ui.year, m);
  return `${back('#/pressupost', 'Pressupost')}<h1 class="h1">Editar pressupost</h1>
  ${m ? `<div class="seg" role="group" aria-label="Quin pressupost"><button type="button" data-act="pres-mode" data-v="any" class="${!monthMode ? 'on' : ''}">General ${ui.year}</button><button type="button" data-act="pres-mode" data-v="mes" class="${monthMode ? 'on' : ''}">Només ${MESOS[m - 1].toLowerCase()}</button></div>` : ''}
  <p class="sub mt12">${monthMode ? `Límits només per a ${MESOS[m - 1].toLowerCase()}. ${own ? 'Aquest mes ja té pressupost propi.' : 'Ara fa servir el general; si deses, tindrà el seu.'}` : 'Límit mensual de cada categoria per a tots els mesos que no tinguin pressupost propi.'} Deixa-ho buit o a 0 si no hi vols límit.</p>
  ${m ? `<button type="button" class="btn ghost full mt12" data-act="pres-propose">${icon('chart', 18)} Omple amb una proposta segons el que he gastat</button><p class="sub small" id="bp-prop"></p>` : ''}
  <form id="fpres" class="form">
    <ul class="plist edit">${p.cat_des.map((c, i) => `<li><label for="bp-${i}">${esc(c)}</label><div class="eurin"><input id="bp-${i}" data-cat="${esc(c)}" class="inp num" inputmode="decimal" placeholder="0" value="${b[c] ? numInput(b[c]) : ''}"><span>€</span></div></li>`).join('')}</ul>
    <p class="sub small mt12">Per afegir, canviar el nom o esborrar categories, ves a <a class="lnk" href="#/categories">Categories</a>.</p>
    <div class="savebar"><div><p class="lbl">Total mensual</p><p class="num b" id="bp-tot">${eur(tot)}</p></div><button class="btn primary" type="submit">Desar</button></div>
    <p class="err" id="bp-err" role="alert"></p>
    ${monthMode && own ? `<button type="button" class="btn ghost full mt12" data-act="pres-clear">Treu el pressupost propi de ${MESOS[m - 1].toLowerCase()} (torna al general)</button>` : ''}
  </form>`;
}
function budgetForm(cat) {
  // Si el mes triat té pressupost propi, es canvia el d'aquell mes; si no, el general de l'any.
  const m = ui.period !== 'any' && hasMonthBudget(store.state, ui.year, ui.period) ? ui.period : null;
  const cur = m ? budgetFor(store.state, ui.year, m, cat) : (store.state.budgets[ui.year] || {})[cat] || 0;
  openSheet(`<header class="sheet-h"><button class="iconbtn" data-close aria-label="Tancar">${icon('x', 22)}</button><h2>${esc(cat)}</h2><span style="width:44px"></span></header>
    <label class="lbl center mt12" for="b-amt">Límit mensual</label>
    <div class="amount"><input id="b-amt" inputmode="decimal" value="${cur ? numInput(cur) : ''}" placeholder="0,00"><span>€</span></div>
    <p class="sub small center">${m ? `Només ${MESOS[m - 1].toLowerCase()} ${ui.year} (té pressupost propi)` : `Pressupost general de ${ui.year}`}. Deixa-ho a 0 si no vols límit.</p><p class="err" id="b-err" role="alert"></p>
    <div class="row-btns"><button class="btn primary" data-save>Desar</button></div>`, {
    title: 'Pressupost',
    onMount: (s) => {
      setTimeout(() => $('#b-amt', s).focus(), 250);
      s.querySelector('[data-save]').onclick = () => {
        const raw = $('#b-amt', s).value; const v = raw.trim() === '' ? 0 : parseAmount(raw);
        if (!(v >= 0)) { $('#b-err', s).textContent = 'Escriu un import vàlid.'; return; }
        const amt = Math.round(v * 100) / 100;
        guard(m ? store.setMonthBudgets(ui.year, m, [[cat, amt]]) : store.setBudget(ui.year, cat, amt), 'Pressupost desat');
      };
    },
  });
}

// ---------------------------------------------------------------- ESTALVIS
function vEstalvis() {
  const c = C();
  const rows = []; for (let m = c.iniMes; m <= 12; m++) rows.push(m);
  return `<h1 class="h1">Estalvis</h1>
  <div class="ringrow"><div class="ringbox">${ring(c.pctObjectiu, 156)}<div class="ringc"><span class="num big2">${c.objectiu > 0 ? pct(c.pctObjectiu, 0) : '—'}</span><span class="sub small">de l'objectiu</span></div></div>
    <div><p class="lbl">Acumulat</p><p class="num kv2">${eur(c.estAcum)}</p><p class="lbl mt12">Objectiu</p><p class="num kv">${c.objectiu > 0 ? eur(c.objectiu) : '—'}</p>
    <p class="sub small">${c.objectiu > 0 ? (c.estAcum >= c.objectiu ? 'Objectiu assolit' : 'En falten ' + eur(c.objectiu - c.estAcum)) : '<a class="lnk" href="#/dades">Defineix-lo</a>'}</p></div></div>
  <button class="btn green full mt20" data-act="saving">Apuntar aportació o retirada</button>
  <section class="block"><h2 class="h2">Evolució</h2>${chartSavings(c.acumMes, c.objectiu, Math.max(c.ultMes, 1), MESOS, c.iniMes)}</section>
  <section class="block"><h2 class="h2">Per mesos</h2><div class="tablewrap"><table class="tbl">
    <thead><tr><th>Mes</th><th>Disponible</th><th>Aportat</th><th>Retirat</th><th>Acumulat</th><th>% obj.</th></tr></thead><tbody>
    ${rows.map((m) => { const i = m - 1; const fut = m > c.ultMes; return `<tr class="${fut ? 'mute' : ''}" data-act="saving" data-m="${m}"><th scope="row">${MESOS[i]}</th><td class="num">${eur(c.net[i])}</td><td class="num ${c.aport[i] ? 'good' : ''}">${c.aport[i] ? '+' + eur(c.aport[i]) : '—'}</td><td class="num ${c.retir[i] ? 'bad' : ''}">${c.retir[i] ? '−' + eur(c.retir[i]) : '—'}</td><td class="num b">${eur(c.acumMes[i])}</td><td class="num">${c.objectiu > 0 ? pct(c.acumMes[i] / c.objectiu, 0) : '—'}</td></tr>`; }).join('')}
    <tr class="tot"><th scope="row">Total</th><td class="num">${eur(c.sobrant)}</td><td class="num">${eur(c.sumAport)}</td><td class="num">${eur(c.sumRetir)}</td><td class="num">${eur(c.estAcum)}</td><td></td></tr>
    </tbody></table></div>
    <p class="sub small">Disponible = ingressos − despeses del mes. Toca un mes per apuntar-hi l'aportació o la retirada.</p></section>
  <a class="block link between" href="#/dades"><span><span class="h2">Dades de partida</span><span class="sub small d">Estalvis inicials ${eur(c.estInicial)} · saldo inicial ${eur(c.Y.saldo_inicial)}</span></span>${icon('right', 18)}</a>
  <p class="sub small">Les aportacions surten del saldo del compte i les retirades hi tornen. El saldo no descompta les inversions.</p>`;
}
function savingForm(month) {
  const c = C();
  const m0 = month || (ui.period !== 'any' ? ui.period : Math.max(c.ultMes, c.iniMes));
  const cur = (m) => (store.state.savings[ui.year] || {})[m] || { aportacio: 0, retirada: 0 };
  openSheet(`<header class="sheet-h"><button class="iconbtn" data-close aria-label="Tancar">${icon('x', 22)}</button><h2>Aportació o retirada</h2><span style="width:44px"></span></header>
    <label class="rowsel"><span>${icon('cal', 18)} Mes</span><select id="s-mon">${MESOS.map((x, i) => `<option value="${i + 1}"${m0 === i + 1 ? ' selected' : ''}>${x} ${ui.year}</option>`).join('')}</select></label>
    <label class="lbl mt16" for="s-ap">Aportació a estalvis del mes</label><input id="s-ap" class="inp num" inputmode="decimal" placeholder="0,00">
    <label class="lbl mt16" for="s-re">Retirada d'estalvis del mes</label><input id="s-re" class="inp num" inputmode="decimal" placeholder="0,00">
    <p class="sub small mt8" id="s-hint"></p><p class="err" id="s-err" role="alert"></p>
    <div class="row-btns"><button class="btn green" data-save>Desar</button></div>`, {
    title: 'Aportació o retirada',
    onMount: (s) => {
      const fill = () => { const m = +$('#s-mon', s).value, v = cur(m); $('#s-ap', s).value = v.aportacio ? numInput(v.aportacio) : ''; $('#s-re', s).value = v.retirada ? numInput(v.retirada) : ''; $('#s-hint', s).textContent = `Disponible aquest mes (ingressos − despeses): ${eur(c.net[m - 1])}. L'import és el total del mes.`; };
      fill(); $('#s-mon', s).onchange = fill;
      s.querySelector('[data-save]').onclick = () => {
        const a = $('#s-ap', s).value.trim() ? parseAmount($('#s-ap', s).value) : 0, r = $('#s-re', s).value.trim() ? parseAmount($('#s-re', s).value) : 0;
        if (!(a >= 0) || !(r >= 0)) { $('#s-err', s).textContent = 'Escriu imports vàlids (0 o més).'; return; }
        guard(store.setSaving(ui.year, +$('#s-mon', s).value, Math.round(a * 100) / 100, Math.round(r * 100) / 100), 'Estalvis actualitzats');
      };
    },
  });
}

// ---------------------------------------------------------------- MÉS i subpantalles
function vMes() {
  const ys = years();
  const row = (href, t, s) => `<a class="mrow" href="${href}"><span><span class="c">${t}</span><span class="s">${s}</span></span>${icon('right', 18)}</a>`;
  const c = C(), p = P();
  return `${back('#/inici', 'Inici')}<h1 class="h1">Més</h1>
  <p class="lbl">Any actiu</p>
  <div class="seg years" role="group" aria-label="Any">${ys.map((y) => `<button data-act="year" data-y="${y}" class="${y === ui.year ? 'on' : ''}" aria-pressed="${y === ui.year}">${y}</button>`).join('')}<button data-act="new-year" aria-label="Afegir any">+ ${ys[ys.length - 1] + 1}</button></div>
  <nav class="mlist" aria-label="Seccions">
    ${row('#/inversions', 'Inversions', `Cartera ${eur(c.valCartera)} · rendibilitat ${pct(c.rendTotal)}`)}
    ${row('#/dades', 'Dades de partida', `Estalvis inicials, objectiu, saldo i mes d'inici (${MESOS[c.iniMes - 1].toLowerCase()})`)}
    ${row('#/categories', 'Categories', `${p.cat_des.length} de despesa i ${p.cat_ing.length} d'ingrés`)}
    ${row('#/ajustos', 'Avisos', `Estalvi bo ${pct(p.llindar_verd, 0)}, acceptable ${pct(p.llindar_taronja, 0)}, pressupost ${pct(p.avis_pres, 0)}`)}
    ${row('#/copia', 'Còpia de seguretat', 'Exportar o importar totes les dades')}
  </nav>
  <section class="block"><h2 class="h2">Compte</h2>
  ${cloudEnabled ? `<p class="sub">Sessió iniciada com a <b>${esc(store.user?.email || '')}</b>. Les dades se sincronitzen entre dispositius.</p><button class="btn ghost full mt12" data-act="logout">${icon('logout', 18)} Tancar sessió</button>`
    : `<p class="sub">Mode local: les dades es guarden només en aquest dispositiu. Fes còpies de seguretat sovint.</p>`}
  </section>
  <section class="block"><h2 class="h2">Instal·lar a l'iPhone</h2><p class="sub">Obre l'app a Safari, toca el botó Compartir i tria «Afegir a la pantalla d'inici». S'obrirà a pantalla completa, com una app.</p></section>`;
}
function vDades() {
  const y = { est_inicial: 0, objectiu: 0, saldo_inicial: 0, mes_inici: 1, ...store.state.years[ui.year] };
  return `${back('#/mes', 'Més')}<h1 class="h1">Dades de partida ${ui.year}</h1>
  <form id="fdades" class="form">
    <label class="lbl" for="d-ini">Estalvis inicials</label><input id="d-ini" class="inp num" inputmode="decimal" value="${numInput(y.est_inicial)}">
    <label class="lbl mt16" for="d-obj">Objectiu d'estalvi</label><input id="d-obj" class="inp num" inputmode="decimal" value="${numInput(y.objectiu)}">
    <label class="lbl mt16" for="d-sal">Saldo inicial del compte</label><input id="d-sal" class="inp num" inputmode="decimal" value="${numInput(y.saldo_inicial)}">
    <label class="lbl mt16" for="d-mes">Mes d'inici del control</label><label class="sel big"><select id="d-mes">${MESOS.map((m, i) => `<option value="${i + 1}"${y.mes_inici === i + 1 ? ' selected' : ''}>${m}</option>`).join('')}</select>${icon('chev', 14)}</label>
    <p class="sub small mt8">Les mitjanes i el pressupost acumulat compten els mesos des del mes d'inici.</p>
    <p class="err" id="d-err" role="alert"></p><button class="btn primary full mt12" type="submit">Desar</button></form>`;
}
function vAjustos() {
  const p = P();
  const f = (id, l, v, s) => `<label class="lbl mt16" for="${id}">${l}</label><div class="pctin"><input id="${id}" class="inp num" inputmode="decimal" value="${numInput(Math.round(v * 1000) / 10)}"><span>%</span></div><p class="sub small">${s}</p>`;
  return `${back('#/mes', 'Més')}<h1 class="h1">Avisos</h1><form id="fajust" class="form">
  ${f('a-v', 'Estalvi bo (verd) a partir de', p.llindar_verd, "Percentatge d'estalvi sobre els ingressos que es mostra en verd.")}
  ${f('a-t', 'Estalvi acceptable (taronja) a partir de', p.llindar_taronja, 'Per sota, es mostra en vermell.')}
  ${f('a-p', 'Avís de pressupost a partir de', p.avis_pres, 'Una categoria passa a «Al límit» quan arriba a aquest percentatge.')}
  <label class="lbl mt16" for="a-dc">Dia de cobrament (opcional)</label><input id="a-dc" class="inp num" inputmode="numeric" placeholder="Ex.: 28" value="${p.dia_cobrament || ''}">
  <p class="sub small">Dia del mes en què cobres. L'Informe et dirà si el saldo hi arriba i quant pots gastar per dia fins llavors.</p>
  <p class="err" id="a-err" role="alert"></p><button class="btn primary full mt16" type="submit">Desar</button></form>`;
}
function vCategories() {
  const p = P();
  const used = (c) => store.state.movements.filter((m) => m.category === c).length;
  const list = (kind, arr, title) => `<section class="block"><div class="between"><h2 class="h2">${title}</h2><button class="lnk btnlink" data-act="cat-add" data-k="${kind}">+ Afegir</button></div>
    <ul class="clist">${arr.map((c) => `<li><span>${esc(c)}<span class="sub small"> · ${used(c)} mov.</span></span><span class="acts"><button class="iconbtn sm" data-act="cat-ren" data-k="${kind}" data-c="${esc(c)}" aria-label="Canviar el nom de ${esc(c)}">${icon('edit', 18)}</button><button class="iconbtn sm" data-act="cat-del" data-k="${kind}" data-c="${esc(c)}" aria-label="Esborrar ${esc(c)}">${icon('trash', 18)}</button></span></li>`).join('')}</ul></section>`;
  return `${back('#/mes', 'Més')}<h1 class="h1">Categories</h1><p class="sub">El tipus (ingrés o despesa) de cada moviment depèn de la llista on és la seva categoria. Si canvies un nom, s'actualitzen tots els moviments i pressupostos.</p>
  ${list('des', p.cat_des, 'Despeses')}${list('ing', p.cat_ing, 'Ingressos')}`;
}
function vCopia() {
  return `${back('#/mes', 'Més')}<h1 class="h1">Còpia de seguretat</h1>
  <section class="block"><h2 class="h2">Exportar</h2><p class="sub">Descarrega un fitxer amb totes les dades (tots els anys).</p><button class="btn primary full mt12" data-act="export">${icon('download', 18)} Descarregar còpia</button></section>
  <section class="block"><h2 class="h2">Importar</h2><p class="sub">Substitueix totes les dades actuals per les del fitxer.</p>
  <label class="btn ghost full mt12 filebtn">${icon('upload', 18)} Triar fitxer<input type="file" id="imp" accept=".json,application/json"></label></section>`;
}
function vInversions() {
  const c = C();
  const items = c.invs;
  return `${back('#/mes', 'Més')}<h1 class="h1">Inversions ${ui.year}</h1>
  <div class="kpis two">
    <div class="kpi"><p class="lbl">Total invertit</p><p class="num kv">${eur(c.totalInvertit)}</p></div>
    <div class="kpi"><p class="lbl">Valor actual</p><p class="num kv">${eur(c.valCartera)}</p></div>
    <div class="kpi"><p class="lbl">Guany / pèrdua</p><p class="num kv ${c.guanyTotal > 0 ? 'good' : c.guanyTotal < 0 ? 'bad' : ''}">${eur(c.guanyTotal)}</p></div>
    <div class="kpi"><p class="lbl">Rendibilitat</p><p class="num kv ${c.rendTotal > 0 ? 'good' : c.rendTotal < 0 ? 'bad' : ''}">${pct(c.rendTotal)}</p></div>
  </div>
  <button class="btn primary full mt16" data-act="inv">${icon('plus', 18, 2)} Afegir posició</button>
  <ul class="movs mt12">${items.map((v) => `<li><button class="mov" data-act="inv" data-id="${v.id}"><span class="mt"><span class="c">${esc(v.producte)}</span><span class="s">Invertit ${eur(v.total)}${v.valor_actual !== '' && v.valor_actual != null ? ' · valor ' + eur(v.valor_actual) : ' · sense valor actual'}</span></span>
    <span class="num amt ${v.guany > 0 ? 'good' : v.guany < 0 ? 'bad' : ''}">${v.guany == null ? '—' : (v.guany >= 0 ? '+' : '') + eur(v.guany)}<span class="s">${v.rend == null ? '' : pct(v.rend)}</span></span></button></li>`).join('') || '<li><p class="empty">Encara no hi ha cap posició.</p></li>'}</ul>
  <p class="sub small mt12">Les inversions no compten com a despesa ni es descompten del saldo. Si no poses el valor actual, la cartera compta el que hi has invertit.</p>`;
}
function invForm(id) {
  const v = store.state.investments.find((x) => x.id === id);
  openSheet(`<header class="sheet-h"><button class="iconbtn" data-close aria-label="Tancar">${icon('x', 22)}</button><h2>${v ? 'Editar posició' : 'Nova posició'}</h2><span style="width:44px"></span></header>
    <label class="lbl" for="i-p">Producte o actiu</label><input id="i-p" class="inp" value="${esc(v?.producte || '')}" placeholder="Ex.: Fons indexat">
    <label class="lbl mt16" for="i-q">Quantitat invertida</label><input id="i-q" class="inp num" inputmode="decimal" value="${numInput(v?.invertit)}">
    <label class="lbl mt16" for="i-a">Aportacions addicionals</label><input id="i-a" class="inp num" inputmode="decimal" value="${numInput(v?.aportacions)}">
    <label class="lbl mt16" for="i-v">Valor actual (opcional)</label><input id="i-v" class="inp num" inputmode="decimal" value="${numInput(v?.valor_actual)}">
    <p class="err" id="i-err" role="alert"></p>
    <div class="row-btns">${v ? `<button class="btn ghost danger-t" data-del>${icon('trash', 18)} Esborrar</button>` : ''}<button class="btn primary" data-save>Desar</button></div>`, {
    title: 'Inversió',
    onMount: (s) => {
      const rd = (id2) => { const t = $(id2, s).value.trim(); return t === '' ? '' : parseAmount(t); };
      s.querySelector('[data-save]').onclick = () => {
        const producte = $('#i-p', s).value.trim(), invertit = rd('#i-q'), aportacions = rd('#i-a'), valor_actual = rd('#i-v');
        if (!producte) return ($('#i-err', s).textContent = 'Escriu el nom del producte.');
        if ([invertit, aportacions, valor_actual].some((x) => x !== '' && !(x >= 0))) return ($('#i-err', s).textContent = 'Els imports han de ser 0 o més.');
        if (invertit === '') return ($('#i-err', s).textContent = 'Escriu la quantitat invertida.');
        guard(store.saveInvestment({ id: v?.id, year: ui.year, producte, invertit, aportacions, valor_actual }), 'Posició desada');
      };
      const d = s.querySelector('[data-del]');
      if (d) d.onclick = async () => { closeSheet(true); if (await confirmSheet(`Vols esborrar «${v.producte}»?`)) guard(store.deleteInvestment(v.id), 'Posició esborrada'); };
    },
  });
}

// ---------------------------------------------------------------- selectors i accions
function periodSheet() {
  const c = C();
  const opt = (v, l, s = '') => `<button class="opt${ui.period === v ? ' on' : ''}" data-p="${v}"><span>${l}</span><span class="sub small">${s}</span></button>`;
  openSheet(`<header class="sheet-h"><span style="width:44px"></span><h2>Període</h2><button class="iconbtn" data-close aria-label="Tancar">${icon('x', 22)}</button></header>
    <div class="opts">${opt('any', 'Any complet ' + ui.year, 'Resum de tot l\'any')}${MESOS.map((m, i) => opt(i + 1, m, c.ing[i] || c.des[i] ? eur(c.ing[i] - c.des[i]) : (i + 1 < c.iniMes ? 'abans de l\'inici' : ''))).join('')}</div>`, {
    title: 'Període',
    onMount: (s) => { s.querySelector('.opts').onclick = (e) => { const b = e.target.closest('[data-p]'); if (!b) return; ui.period = b.dataset.p === 'any' ? 'any' : +b.dataset.p; closeSheet(); render(); }; },
  });
}
function newYearSheet() {
  const ys = years(); const prev = ys[ys.length - 1], ny = prev + 1;
  const co = carryOver(store.state, prev, today());
  openSheet(`<header class="sheet-h"><button class="iconbtn" data-close aria-label="Tancar">${icon('x', 22)}</button><h2>Crear l'any ${ny}</h2><span style="width:44px"></span></header>
    <p class="sub">Les dades de partida surten del tancament del ${prev}. Les pots canviar després a Dades de partida.</p>
    <ul class="rows mt12"><li><span>Estalvis inicials</span><span class="num">${eur(co.est_inicial)}</span></li><li><span>Saldo inicial del compte</span><span class="num">${eur(co.saldo_inicial)}</span></li><li><span>Objectiu</span><span class="num">${eur(co.objectiu)}</span></li><li><span>Mes d'inici</span><span>Gener</span></li></ul>
    <p class="sub small mt8">També es copien els pressupostos i les posicions d'inversió del ${prev}.</p>
    <div class="row-btns"><button class="btn primary" data-save>Crear ${ny}</button></div>`, {
    title: 'Any nou',
    onMount: (s) => {
      s.querySelector('[data-save]').onclick = async () => {
        try {
          await store.setYear(ny, co);
          for (const [cat, a] of Object.entries(store.state.budgets[prev] || {})) if (a) await store.setBudget(ny, cat, a);
          for (const v of store.state.investments.filter((x) => x.year === prev)) await store.saveInvestment({ ...v, id: undefined, year: ny });
          ui.year = ny; localStorage.setItem('cf-year', ny); ui.period = ny === today().getFullYear() ? today().getMonth() + 1 : 'any';
          closeSheet(); toast(`Any ${ny} creat`); render();
        } catch (e) { toast('No s\'ha pogut crear: ' + e.message, 'bad'); }
      };
    },
  });
}
function catSheet(kind, old) {
  const p = P(); const key = kind === 'des' ? 'cat_des' : 'cat_ing';
  openSheet(`<header class="sheet-h"><button class="iconbtn" data-close aria-label="Tancar">${icon('x', 22)}</button><h2>${old ? 'Canviar el nom' : 'Nova categoria'}</h2><span style="width:44px"></span></header>
    <label class="lbl" for="c-n">Nom</label><input id="c-n" class="inp" maxlength="40" value="${esc(old || '')}"><p class="err" id="c-err" role="alert"></p>
    <div class="row-btns"><button class="btn primary" data-save>Desar</button></div>`, {
    title: 'Categoria',
    onMount: (s) => {
      setTimeout(() => $('#c-n', s).focus(), 250);
      s.querySelector('[data-save]').onclick = () => {
        const n = $('#c-n', s).value.trim();
        if (!n) return ($('#c-err', s).textContent = 'Escriu un nom.');
        if (n !== old && [...p.cat_des, ...p.cat_ing].includes(n)) return ($('#c-err', s).textContent = 'Ja existeix una categoria amb aquest nom.');
        if (old) { if (n === old) return closeSheet(); guard(store.renameCategory(kind, old, n), 'Nom canviat'); }
        else guard(store.setProfile({ ...p, [key]: [...p[key], n] }), 'Categoria afegida');
      };
    },
  });
}

async function onClick(e) {
  const a = e.target.closest('[data-act]');
  if (!a) return;
  const act = a.dataset.act;
  if (act === 'new-mov') movForm(null);
  else if (act === 'edit-mov') movForm(store.state.movements.find((m) => m.id === a.dataset.id));
  else if (act === 'period') periodSheet();
  else if (act === 'mov-type') { ui.mov.type = a.dataset.v; render(); }
  else if (act === 'edit-budget') budgetForm(a.dataset.cat);
  else if (act === 'cat-movs') catMovsSheet(a.dataset.cat);
  else if (act === 'pres-mode') { ui.presMode = a.dataset.v; render(); }
  else if (act === 'pres-propose') {
    const m = presMonth(); if (!m) return;
    const pr = proposeBudget(store.state, ui.year, m);
    document.querySelectorAll('#fpres input[data-cat]').forEach((el) => { const r = pr.rows.find((x) => x.cat === el.dataset.cat); el.value = r && r.suggest ? numInput(r.suggest) : ''; });
    $('#fpres').dispatchEvent(new Event('input'));
    $('#bp-prop').textContent = pr.months.length
      ? `Mitjana de ${pr.months.map((x) => MESOS[x.month - 1].toLowerCase()).join(', ')}, arrodonida a 5 €. Revisa-la i prem Desar.`
      : 'Encara no hi ha mesos anteriors amb despeses: es mantenen els límits que tenies.';
  } else if (act === 'pres-clear') {
    const m = presMonth();
    if (m && (await confirmSheet(`${MESOS[m - 1]} tornarà a fer servir el pressupost general. Vols continuar?`, 'Treure'))) { await guard(store.clearMonthBudget(ui.year, m), 'Ara fa servir el general'); ui.presMode = null; location.hash = '#/pressupost'; }
  }
  else if (act === 'saving') savingForm(a.dataset.m ? +a.dataset.m : null);
  else if (act === 'inv') invForm(a.dataset.id);
  else if (act === 'year') { ui.year = +a.dataset.y; localStorage.setItem('cf-year', ui.year); ui.period = ui.year === today().getFullYear() ? today().getMonth() + 1 : 'any'; render(); toast('Any ' + ui.year); }
  else if (act === 'new-year') newYearSheet();
  else if (act === 'cat-add') catSheet(a.dataset.k);
  else if (act === 'cat-ren') catSheet(a.dataset.k, a.dataset.c);
  else if (act === 'cat-del') {
    const k = a.dataset.k, c = a.dataset.c, key = k === 'des' ? 'cat_des' : 'cat_ing';
    const n = store.state.movements.filter((m) => m.category === c).length;
    if (n) return toast(`No es pot esborrar: té ${n} moviments. Canvia-li el nom o mou-los abans.`, 'warn');
    if (await confirmSheet(`Vols esborrar la categoria «${c}»?`)) guard(store.setProfile({ ...P(), [key]: P()[key].filter((x) => x !== c) }), 'Categoria esborrada');
  } else if (act === 'export') {
    const blob = new Blob([store.exportJSON()], { type: 'application/json' });
    const url = URL.createObjectURL(blob); const l = document.createElement('a');
    l.href = url; l.download = `control-financer-${new Date().toISOString().slice(0, 10)}.json`; document.body.appendChild(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
  } else if (act === 'logout') { if (await confirmSheet('Vols tancar la sessió en aquest dispositiu?', 'Tancar sessió')) { await store.signOut(); location.hash = ''; renderLogin(); } }
}

function bindView(r) {
  if (r === 'moviments') {
    const q = $('#q'); if (q) q.oninput = () => { ui.mov.q = q.value; render(); };
    $('#fcat').onchange = (e) => { ui.mov.cat = e.target.value; render(); };
    $('#fmonth').onchange = (e) => { ui.mov.month = e.target.value; render(); };
  }
  if (r === 'dades') $('#fdades').onsubmit = (e) => {
    e.preventDefault();
    const vals = ['#d-ini', '#d-obj', '#d-sal'].map((s) => { const t = $(s).value.trim(); return t === '' ? 0 : parseAmount(t); });
    if (vals.some((v) => !(v >= 0))) return ($('#d-err').textContent = 'Els imports han de ser 0 o més.');
    guard(store.setYear(ui.year, { est_inicial: vals[0], objectiu: vals[1], saldo_inicial: vals[2], mes_inici: +$('#d-mes').value }), 'Dades desades');
  };
  if (r === 'editar-pressupost') {
    const f = $('#fpres'), inputs = [...f.querySelectorAll('input[data-cat]')];
    const val = (el) => (el.value.trim() === '' ? 0 : parseAmount(el.value));
    f.oninput = () => { const t = inputs.reduce((s2, el) => s2 + (val(el) >= 0 ? val(el) : 0), 0); $('#bp-tot').textContent = eur(t); };
    f.onsubmit = async (e) => {
      e.preventDefault();
      const bad = inputs.find((el) => !(val(el) >= 0));
      if (bad) { $('#bp-err').textContent = `L'import de «${bad.dataset.cat}» no és vàlid.`; bad.focus(); return; }
      const m = presMonth();
      const all = inputs.map((el) => [el.dataset.cat, Math.round(val(el) * 100) / 100]);
      try {
        if (ui.presMode === 'mes' && m) {
          await store.setMonthBudgets(ui.year, m, all);
          toast(`Pressupost de ${MESOS[m - 1].toLowerCase()} desat`);
        } else {
          const cur = store.state.budgets[ui.year] || {};
          const changes = all.filter(([c, v]) => (+cur[c] || 0) !== v);
          for (const [c, v] of changes) await store.setBudget(ui.year, c, v);
          toast(changes.length ? 'Pressupost desat' : 'No hi ha canvis');
        }
        ui.presMode = null; location.hash = '#/pressupost';
      }
      catch (err) { toast('No s\'ha pogut desar: ' + err.message, 'bad'); }
    };
  }
  if (r === 'ajustos') $('#fajust').onsubmit = (e) => {
    e.preventDefault();
    const [v, t, p] = ['#a-v', '#a-t', '#a-p'].map((s) => parseAmount($(s).value) / 100);
    if (![v, t, p].every((x) => x >= 0 && x <= 1)) return ($('#a-err').textContent = 'Escriu percentatges entre 0 i 100.');
    if (t > v) return ($('#a-err').textContent = "L'estalvi acceptable no pot ser més alt que l'estalvi bo.");
    const dcRaw = $('#a-dc').value.trim(), dc = dcRaw === '' ? null : Math.round(+dcRaw);
    if (dc !== null && !(dc >= 1 && dc <= 31)) return ($('#a-err').textContent = 'El dia de cobrament ha de ser entre 1 i 31.');
    guard(store.setProfile({ ...P(), llindar_verd: v, llindar_taronja: t, avis_pres: p, dia_cobrament: dc }), 'Avisos desats');
  };
  if (r === 'copia') $('#imp').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    const text = await f.text();
    if (!(await confirmSheet('Això substituirà totes les dades actuals per les del fitxer. Vols continuar?', 'Importar'))) return;
    try { await store.importJSON(text); start(); toast('Dades importades'); } catch (err) { toast('No s\'ha pogut importar: ' + err.message, 'bad'); }
  };
}

// ---------------------------------------------------------------- login i benvinguda
function renderLogin(mode = 'in', msg = '') {
  $('#app').innerHTML = `<main class="view auth"><div class="brand"><span class="logo">CF</span><h1 class="h1">Control Financer</h1><p class="sub">Ingressos, despeses, pressupost i estalvis, al mòbil i a l'ordinador.</p></div>
  <form id="fauth" class="form">
    <label class="lbl" for="l-e">Correu electrònic</label><input id="l-e" class="inp" type="email" autocomplete="email" required>
    <label class="lbl mt16" for="l-p">Contrasenya</label><input id="l-p" class="inp" type="password" autocomplete="${mode === 'up' ? 'new-password' : 'current-password'}" minlength="6" required>
    <p class="err" id="l-err" role="alert">${esc(msg)}</p>
    <button class="btn primary full" type="submit">${mode === 'up' ? 'Crear compte' : 'Entrar'}</button>
    <button class="btn ghost full mt12" type="button" id="l-sw">${mode === 'up' ? 'Ja tinc compte' : 'Crear un compte nou'}</button>
    ${mode === 'in' ? '<button class="lnk btnlink mt16" type="button" id="l-fg">He oblidat la contrasenya</button>' : ''}
  </form></main>`;
  $('#l-sw').onclick = () => renderLogin(mode === 'up' ? 'in' : 'up');
  const fg = $('#l-fg'); if (fg) fg.onclick = async () => { const em = $('#l-e').value.trim(); if (!em) return ($('#l-err').textContent = 'Escriu el correu primer.'); try { await store.resetPassword(em); $('#l-err').textContent = "T'hem enviat un correu per canviar la contrasenya."; } catch (e) { $('#l-err').textContent = e.message; } };
  $('#fauth').onsubmit = async (e) => {
    e.preventDefault(); const em = $('#l-e').value.trim(), pw = $('#l-p').value;
    const btn = e.submitter || $('#fauth button[type=submit]'); btn.disabled = true;
    try {
      if (mode === 'up') { const ok = await store.signUp(em, pw); if (!ok) { btn.disabled = false; return renderLogin('in', 'Compte creat. Confirma el correu que t\'hem enviat i després entra.'); } }
      else await store.signIn(em, pw);
      await store.load(); start();
    } catch (err) { btn.disabled = false; $('#l-err').textContent = traduir(err.message); }
  };
}
const traduir = (m) => (/invalid login/i.test(m) ? 'Correu o contrasenya incorrectes.' : /not confirmed/i.test(m) ? 'Encara no has confirmat el correu.' : /already registered/i.test(m) ? 'Aquest correu ja té compte.' : m);
function renderWelcome() {
  const t = today();
  $('#app').innerHTML = `<main class="view auth"><div class="brand"><span class="logo">CF</span><h1 class="h1">Benvingut</h1><p class="sub">Comença de zero o importa una còpia de les teves dades.</p></div>
  <button class="btn primary full" id="w-new">Començar de zero</button>
  <label class="btn ghost full mt12 filebtn">${icon('upload', 18)} Importar una còpia (.json)<input type="file" id="w-imp" accept=".json,application/json"></label>
  <p class="sub small mt16">Si comences de zero, el control comença a ${MESOS[t.getMonth()].toLowerCase()} de ${t.getFullYear()} amb les categories habituals.</p>
  <p class="err" id="w-err" role="alert"></p></main>`;
  $('#w-new').onclick = async () => { try { await store.startFresh(t.getFullYear(), t.getMonth() + 1); start(); } catch (e) { $('#w-err').textContent = e.message; } };
  $('#w-imp').onchange = async (e) => { const f = e.target.files[0]; if (!f) return; try { await store.importJSON(await f.text()); start(); toast('Dades importades'); } catch (err) { $('#w-err').textContent = 'No s\'ha pogut importar: ' + err.message; } };
}
function renderFatal(e) {
  $('#app').innerHTML = `<main class="view auth"><h1 class="h1">No s'ha pogut connectar</h1><p class="sub">${esc(e.message)}</p><button class="btn primary full mt16" onclick="location.reload()">Tornar-ho a provar</button></main>`;
}

boot();
export { DEFAULT_PROFILE };
