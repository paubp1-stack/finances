// Càlculs: rèplica de les fórmules de l'Excel Control Financer (pestanyes Càlculs, Dashboard, mesos, Pressupost, Estalvis, Inversions)
export const MESOS = ['Gener','Febrer','Març','Abril','Maig','Juny','Juliol','Agost','Setembre','Octubre','Novembre','Desembre'];

export const DEFAULT_PROFILE = {
  cat_des: ['Alimentació','Restaurants i cafeteries','Transport i gasolina','Oci i entreteniment','Compres personals','Roba i calçat','Esport','Subscripcions','Habitatge','Telèfon i internet','Viatges','Salut','Educació','Bizum enviat','Regals','Altres'],
  cat_ing: ['Cobrament','Bizum rebut','Nòmina','Beques i ajudes','Família','Rendiments','Altres ingressos'],
  llindar_verd: 0.2, llindar_taronja: 0.1, avis_pres: 0.85,
};
export const DEFAULT_YEAR = { est_inicial: 0, objectiu: 0, saldo_inicial: 0, mes_inici: 1 };

const n = (v) => (typeof v === 'number' && isFinite(v) ? v : (v === '' || v == null ? 0 : (isFinite(+v) ? +v : 0)));
const sum = (a) => a.reduce((s, x) => s + n(x), 0);
const r2 = (x) => Math.round(x * 100) / 100;

// Tipus automàtic segons la categoria (Registre!F)
export function tipus(cat, profile) {
  if (profile.cat_ing.includes(cat)) return 'Ingrés';
  if (profile.cat_des.includes(cat)) return 'Despesa';
  return null; // "Categoria desconeguda": no compta enlloc, com a l'Excel
}

// Estat d'una categoria de pressupost (Pressupost!H)
export function estatPres(budget, real, avis) {
  if (!(budget > 0)) return real > 0 ? 'sense' : 'buit';
  const g = real / budget;
  if (g > 1) return 'superat';
  if (g >= avis) return 'limit';
  return 'ok';
}
export const ESTAT_TXT = { sense: 'Sense pressupost', buit: '—', superat: 'Superat', limit: 'Al límit', ok: 'Dins pressupost' };

// Pressupost propi d'un mes (any → mes → categoria). Si un mes en té, substitueix el general de l'any.
export function hasMonthBudget(state, year, month) {
  const o = state.monthBudgets?.[year]?.[month];
  return !!o && Object.keys(o).length > 0;
}
export function budgetFor(state, year, month, cat) {
  const o = state.monthBudgets?.[year]?.[month];
  if (o && Object.keys(o).length > 0) return n(o[cat]);
  return n(state.budgets[year]?.[cat]);
}
// Proposta per a un mes a partir del que has gastat els mesos anteriors (fins a 3, des de l'inici del control):
// la mitjana de cada categoria arrodonida cap amunt a 5 €; si no hi ha historial, el límit que ja tenia.
export function proposeBudget(state, year, month) {
  const months = []; let y = year, m = month;
  for (let k = 0; k < 12 && months.length < 3; k++) {
    m -= 1; if (m < 1) { m = 12; y -= 1; }
    const Y = state.years[y]; if (!Y) break;
    if (m < (n(Y.mes_inici) || 1)) break;
    months.push({ year: y, month: m });
  }
  const real = (cat, p) => sum(state.movements.filter((x) => x.year === p.year && x.month === p.month && x.category === cat).map((x) => x.amount));
  const rows = state.profile.cat_des.map((cat) => {
    const per = months.map((p) => real(cat, p));
    const avg = months.length ? sum(per) / months.length : 0;
    const current = budgetFor(state, year, month, cat) || n(state.budgets[year - 1]?.[cat]);
    return { cat, avg: r2(avg), current, suggest: avg > 0 ? Math.ceil(avg / 5) * 5 : current };
  });
  return { months, rows, total: sum(rows.map((r) => r.suggest)) };
}

export function computeYear(state, year, today = new Date()) {
  const P = state.profile;
  const Y = { ...DEFAULT_YEAR, ...(state.years[year] || {}) };
  const movs = state.movements.filter((m) => m.year === year);
  const ing = Array(12).fill(0), des = Array(12).fill(0);
  const catM = {}; // categoria -> [12]
  for (const m of movs) {
    const t = tipus(m.category, P);
    const i = m.month - 1;
    if (i < 0 || i > 11) continue;
    (catM[m.category] ||= Array(12).fill(0))[i] += n(m.amount);
    if (t === 'Ingrés') ing[i] += n(m.amount);
    else if (t === 'Despesa') des[i] += n(m.amount);
  }
  const sv = state.savings[year] || {};
  const aport = MESOS.map((_, i) => n(sv[i + 1]?.aportacio));
  const retir = MESOS.map((_, i) => n(sv[i + 1]?.retirada));
  const net = MESOS.map((_, i) => ing[i] - des[i]);

  const totalIng = sum(ing), totalDes = sum(des), sobrant = totalIng - totalDes;
  // Ult_Mes i N_Mesos (Càlculs C18, C19, E19)
  const cy = today.getFullYear();
  const base = year < cy ? 12 : year === cy ? today.getMonth() + 1 : 0;
  let lastData = 0;
  for (let i = 0; i < 12; i++) if (ing[i] || des[i] || aport[i] || retir[i]) lastData = i + 1;
  const ultMes = Math.max(base, lastData);
  const iniMes = Math.min(Math.max(n(Y.mes_inici) || 1, 1), 12);
  const nMesos = Math.max(ultMes - iniMes + 1, 1);

  // Estalvis (pestanya Estalvis)
  const estInicial = n(Y.est_inicial), objectiu = n(Y.objectiu);
  const acumMes = []; let acc = estInicial;
  for (let i = 0; i < 12; i++) { acc += aport[i] - retir[i]; acumMes.push(acc); }
  const sumAport = sum(aport), sumRetir = sum(retir);
  const estAcum = estInicial + sumAport - sumRetir;
  const pctObjectiu = objectiu > 0 ? estAcum / objectiu : 0;

  // Inversions
  const invs = (state.investments || []).filter((v) => v.year === year).map((v) => {
    const hasInv = !(v.invertit === '' || v.invertit == null) || !(v.aportacions === '' || v.aportacions == null);
    const total = hasInv ? n(v.invertit) + n(v.aportacions) : null;
    const hasVal = !(v.valor_actual === '' || v.valor_actual == null);
    const guany = hasVal && total != null ? n(v.valor_actual) - total : null;
    const rend = guany != null && total ? guany / total : null;
    return { ...v, total, guany, rend };
  });
  const totalInvertit = sum(invs.map((v) => v.total));
  const valCartera = sum(invs.map((v) => (v.valor_actual === '' || v.valor_actual == null ? 0 : v.valor_actual))) +
    sum(invs.filter((v) => v.valor_actual === '' || v.valor_actual == null).map((v) => v.total));
  const guanyTotal = sum(invs.map((v) => v.guany));
  const baseRend = sum(invs.filter((v) => !(v.valor_actual === '' || v.valor_actual == null)).map((v) => v.total));
  const rendTotal = baseRend > 0 ? guanyTotal / baseRend : 0;

  // Saldo i patrimoni (C62, C59)
  const saldo = n(Y.saldo_inicial) + totalIng - totalDes - sumAport + sumRetir;
  const patrimoni = saldo + estAcum + valCartera;

  // Categories
  const budgets = state.budgets[year] || {};
  const own = MESOS.map((_, i) => hasMonthBudget(state, year, i + 1));
  const catDes = P.cat_des.map((c, idx) => {
    const m = catM[c] || Array(12).fill(0);
    const anual = sum(m), b = n(budgets[c]);
    const budgetMes = MESOS.map((_, i) => budgetFor(state, year, i + 1, c));
    const budgetAny = sum(budgetMes.slice(iniMes - 1, ultMes));
    return { cat: c, idx, mes: m, anual, budget: b, budgetMes, budgetAny, superatAny: budgetAny > 0 && anual > budgetAny };
  });
  const catIng = P.cat_ing.map((c, idx) => ({ cat: c, idx, mes: catM[c] || Array(12).fill(0), anual: sum(catM[c] || []) }));
  const rank = (arr, key) => [...arr].sort((a, b) => (b[key] - a[key]) || (a.idx - b.idx));
  let mesMaxIdx = -1, maxDes = 0;
  des.forEach((v, i) => { if (v > maxDes) { maxDes = v; mesMaxIdx = i; } });
  let catMax = null;
  for (const c of catDes) if (c.anual > 0 && (!catMax || c.anual > catMax.anual)) catMax = c;
  // Pressupost total de cada mes (el propi del mes o el general).
  const budgetTotal = MESOS.map((_, i) => sum(catDes.map((d) => d.budgetMes[i])));
  const budgetTotalMes = sum(P.cat_des.map((c) => budgets[c]));

  return {
    year, Y, ing, des, net, aport, retir, catM, totalIng, totalDes, sobrant,
    pctEstalvi: totalIng > 0 ? sobrant / totalIng : 0,
    despMitjana: totalDes === 0 ? 0 : totalDes / nMesos,
    ingMitjana: totalIng === 0 ? 0 : totalIng / nMesos,
    capacitat: sobrant / nMesos,
    despIngr: totalIng > 0 ? totalDes / totalIng : 0,
    ultMes, iniMes, nMesos,
    mesMax: mesMaxIdx >= 0 ? MESOS[mesMaxIdx] : null, mesMaxImport: maxDes,
    catMax: catMax ? catMax.cat : null, catMaxImport: catMax ? catMax.anual : 0,
    superades: catDes.filter((c) => c.superatAny).length,
    estInicial, objectiu, acumMes, sumAport, sumRetir, estAcum, pctObjectiu,
    invs, totalInvertit, valCartera, guanyTotal, rendTotal,
    saldo, patrimoni, catDes, catIng,
    rankIng: rank(catIng, 'anual').filter((c) => c.anual > 0).map((c) => ({ ...c, pctIng: totalIng > 0 ? c.anual / totalIng : 0 })),
    rankDesAny: rank(catDes, 'anual').filter((c) => c.anual > 0).map((c) => ({ ...c, pctIng: totalIng > 0 ? c.anual / totalIng : 0, pctDes: totalDes > 0 ? c.anual / totalDes : 0 })),
    budgetTotalMes, budgetTotal, own,
    movs,
  };
}

// Pressupost per període: 'any' o 1..12 (Pressupost!D:H)
export function pressupost(c, period, avis) {
  const rows = c.catDes.map((d) => {
    const budget = period === 'any' ? d.budgetAny : d.budgetMes[period - 1];
    const real = period === 'any' ? d.anual : d.mes[period - 1];
    const monthly = period === 'any' ? d.budget : d.budgetMes[period - 1];
    return { cat: d.cat, monthly, budget, real, diff: budget > 0 ? budget - real : null, pct: budget > 0 ? real / budget : null, estat: estatPres(budget, real, avis), idx: d.idx };
  });
  const totBudget = sum(rows.map((r) => r.budget)), totReal = sum(rows.map((r) => r.real));
  return { rows, totBudget, totReal };
}

// Vista mensual (pestanyes Gener…Desembre)
export function monthView(c, m, avis) {
  const i = m - 1;
  const ing = c.ing[i], des = c.des[i], est = ing - des;
  const prev = (arr) => (m > 1 ? arr[i - 1] : null);
  const from = c.iniMes - 1; // la mitjana compta des del mes d'inici del control
  const avg = (arr) => (i > from ? sum(arr.slice(from, i)) / (i - from) : null);
  const row = (label, arr) => {
    const cur = arr[i], p = prev(arr);
    const dif = p == null ? null : cur - p;
    return { label, cur, prev: p, avg: avg(arr), dif, var: p == null || p === 0 ? null : cur / p - 1, trend: dif == null ? null : dif > 0 ? 'up' : dif < 0 ? 'down' : 'eq' };
  };
  const estalviArr = c.ing.map((x, k) => x - c.des[k]);
  const pres = pressupost(c, m, avis);
  const budgetTotal = c.budgetTotal[i];
  let estat = 'ok';
  if (ing + des === 0) estat = 'buit';
  else if (est < 0) estat = 'alerta';
  else if (budgetTotal > 0 && des > budgetTotal) estat = 'atencio';
  return {
    m, ing, des, est, pct: ing > 0 ? est / ing : 0, aport: c.aport[i],
    budgetTotal, disponible: budgetTotal === 0 ? null : budgetTotal - des, estat,
    comparacio: [row('Ingressos', c.ing), row('Despeses', c.des), row('Estalvi', estalviArr), row('Aportació a estalvis', c.aport)],
    pres: pres.rows.map((r) => ({ ...r, pctTotal: des > 0 ? r.real / des : 0 })),
    ingCats: c.catIng.map((x) => ({ cat: x.cat, v: x.mes[i] })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v),
  };
}

// Dades de partida per a un any nou a partir del tancament de l'anterior
export { r2, n as num };
export function carryOver(state, prevYear, today) {
  const c = computeYear(state, prevYear, today);
  return { est_inicial: r2(c.estAcum), objectiu: c.objectiu, saldo_inicial: r2(c.saldo), mes_inici: 1 };
}
