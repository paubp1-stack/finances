// Informe del dia (el "CFO personal"): mes, setmana i dia, pressupost per categoria amb previsió a final de mes,
// patrons (despeses repetides, grans, poc clares) i quatre conclusions. Només fa servir les dades de l'app.
import { budgetFor, computeYear, tipus, r2 } from './calc.js';

// Despeses que no creixen amb els dies (quota fixa) i despeses puntuals (no s'extrapolen).
const FIXED = new Set(['Esport', 'Subscripcions', 'Telèfon i internet', 'Habitatge', 'Educació']);
const LUMPY = new Set(['Regals', 'Viatges', 'Roba i calçat', 'Salut']);
// Categories on hi ha marge real per decidir.
const FLEX = new Set(['Restaurants i cafeteries', 'Oci i entreteniment', 'Alimentació', 'Compres personals', 'Transport i gasolina', 'Bizum enviat', 'Altres']);

const pad = (x) => String(x).padStart(2, '0');
const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = (k, n) => { const d = new Date(`${k}T12:00:00`); d.setDate(d.getDate() + n); return keyOf(d); };
const e = (v) => `${r2(v).toFixed(2).replace('.', ',')} €`;
const norm = (s) => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z ]/g, '').trim();
const VAGUE = /^(nose|no se|ajustar|ajust|altres|varis|\?)/;
const dmy = (k) => `${Number(k.slice(8))}/${Number(k.slice(5, 7))}`;

export function finReport(state, now = new Date()) {
  const today = keyOf(now);
  const year = now.getFullYear(), month = now.getMonth() + 1, dom = now.getDate();
  const dim = new Date(year, month, 0).getDate();
  const daysLeft = dim - dom;
  const S = state.profile;
  const c = computeYear(state, year, now);
  // Sense data, el moviment no compta a cap dia ni setmana.
  const lite = (m) => ({ day: m.occurred_at ? keyOf(new Date(m.occurred_at)) : null, concept: m.concept, cat: m.category, amount: +m.amount });
  const isDes = (m) => tipus(m.category, S) === 'Despesa';
  const isIng = (m) => tipus(m.category, S) === 'Ingrés';
  const all = state.movements;
  const monthMovs = all.filter((m) => m.year === year && m.month === month);
  const des = monthMovs.filter(isDes).map(lite);
  const sum = (l) => r2(l.reduce((s, x) => s + x.amount, 0));

  // Setmana (de dilluns a avui) comparada amb el mateix tram de la setmana passada.
  const wd = (now.getDay() + 6) % 7;
  const weekFrom = addDays(today, -wd);
  const allDes = all.filter(isDes).map(lite);
  const inRange = (a, b) => allDes.filter((x) => x.day && x.day >= a && x.day <= b);
  const dayItems = allDes.filter((x) => x.day === today);

  // Mes anterior: total i mateix tram de dies.
  const pm = month === 1 ? { y: year - 1, m: 12 } : { y: year, m: month - 1 };
  const prevMovs = all.filter((m) => m.year === pm.y && m.month === pm.m && isDes(m)).map(lite);
  const prevStart = `${pm.y}-${pad(pm.m)}-01`;
  const firstDated = prevMovs.map((x) => x.day).filter(Boolean).sort()[0] ?? null;
  const prevComplete = !!firstDated && firstDated <= addDays(prevStart, 3);
  const prevSameTo = `${prevStart.slice(0, 8)}${pad(Math.min(dom, new Date(pm.y, pm.m, 0).getDate()))}`;
  const prevSame = prevComplete ? sum(prevMovs.filter((x) => x.day && x.day <= prevSameTo)) : null;
  const prevTotal = prevMovs.length ? sum(prevMovs) : null;

  // Pressupost per categoria amb previsió a final de mes.
  const order = { superat: 0, risc: 1, sense: 2, ok: 3 };
  const cats = S.cat_des.map((cat) => {
    const budget = budgetFor(state, year, month, cat);
    const spent = sum(des.filter((x) => x.cat === cat));
    // Les despeses de 40 € o més no s'extrapolen: només el ritme del dia a dia.
    const routine = sum(des.filter((x) => x.cat === cat && x.amount < 40));
    const forecast = r2(FIXED.has(cat) ? Math.max(spent, budget) : LUMPY.has(cat) ? spent : spent + (routine / dom) * daysLeft);
    const st = !(budget > 0) ? (spent > 0 ? 'sense' : 'ok') : spent > budget ? 'superat' : forecast > budget * 1.05 ? 'risc' : 'ok';
    return { cat, budget, spent, pct: budget > 0 ? spent / budget : null, left: r2(budget - spent), forecast, state: st };
  }).filter((r) => r.budget > 0 || r.spent > 0).sort((a, b) => order[a.state] - order[b.state] || b.spent - a.spent);

  const budgetTotal = r2(cats.reduce((s, r) => s + r.budget, 0));
  const desMonth = sum(des);
  const ingMonth = r2(monthMovs.filter(isIng).reduce((s, m) => s + +m.amount, 0));
  const forecast = r2(cats.reduce((s, r) => s + r.forecast, 0));

  // Patrons dels últims 30 dies.
  const from30 = addDays(today, -30);
  const groups = new Map();
  for (const x of allDes.filter((x) => !x.day || x.day >= from30)) {
    const k = norm(x.concept).split(' ').slice(0, 2).join(' ');
    if (!k) continue;
    const g = groups.get(k) || { concept: x.concept, n: 0, total: 0 };
    g.n++; g.total = r2(g.total + x.amount); groups.set(k, g);
  }
  const repeated = [...groups.values()].filter((g) => g.n >= 2).sort((a, b) => b.total - a.total).slice(0, 5);
  const vague = des.filter((x) => x.cat === 'Altres' || VAGUE.test(norm(x.concept)));
  const big = des.filter((x) => FLEX.has(x.cat) && x.amount >= 40).sort((a, b) => b.amount - a.amount);

  const remainingBudget = r2(budgetTotal - desMonth);
  const dailyAllowance = budgetTotal > 0 && daysLeft > 0 ? r2(Math.max(0, remainingBudget) / (daysLeft + 1)) : null;
  const projectedRest = r2(Math.max(0, forecast - desMonth));

  // Pròxim cobrament (si hi ha dia de cobrament configurat).
  const pd = S.dia_cobrament || null;
  let payday = null;
  if (pd) {
    const k = (y, m) => `${y}-${pad(m)}-${pad(Math.min(pd, new Date(y, m, 0).getDate()))}`;
    const thisKey = k(year, month);
    const received = monthMovs.filter(isIng).map(lite).some((x) => x.day && x.day >= addDays(thisKey, -3));
    const nm = month === 12 ? { y: year + 1, m: 1 } : { y: year, m: month + 1 };
    const date = received ? k(nm.y, nm.m) : thisKey;
    const late = !received && today > thisKey;
    const daysUntil = late ? 0 : Math.max(0, Math.round((Date.parse(`${date}T12:00:00`) - Date.parse(`${today}T12:00:00`)) / 86400000));
    const routineRate = sum(des.filter((x) => x.amount < 40 && !FIXED.has(x.cat) && !LUMPY.has(x.cat))) / dom;
    const need = r2(routineRate * daysUntil);
    payday = { date, daysUntil, late, need, perDay: daysUntil > 0 ? r2(Math.max(0, c.saldo) / daysUntil) : r2(c.saldo), enough: c.saldo >= need };
  }

  // ---- Què falta ----
  const missing = [];
  if (!ingMonth) missing.push('Aquest mes encara no hi ha cap ingrés apuntat.');
  const undatedAll = all.filter((m) => !m.occurred_at).length;
  const undated = monthMovs.filter((m) => !m.occurred_at).length;
  if (undatedAll) missing.push(`${undatedAll} ${undatedAll === 1 ? 'moviment no té' : 'moviments no tenen'} data${undated ? ` (${undated} d'aquest mes)` : ''}: compten al seu mes però no al dia ni a la setmana. Toca'ls a Moviments per posar-hi el dia.`);
  if (prevSame === null && prevTotal !== null) missing.push("El mes passat no està complet a l'app: la comparació amb el mes anterior és orientativa.");
  const subs = cats.find((r) => r.cat === 'Subscripcions');
  if (subs && subs.budget > 0 && subs.spent === 0) missing.push(`Tens ${e(subs.budget)} de pressupost de subscripcions però cap apuntada aquest mes.`);
  if (!pd) missing.push('Si poses el dia de cobrament (Més > Avisos), l\'informe et dirà si el saldo hi arriba.');

  // ---- Conclusions ----
  const pace = budgetTotal > 0 ? desMonth / (budgetTotal * (dom / dim)) : null;
  const over = cats.filter((r) => r.state === 'superat'), risk = cats.filter((r) => r.state === 'risc');
  const diagnosi = budgetTotal <= 0
    ? `Aquest mes portes ${e(desMonth)} gastats i no tens pressupost definit: sense límit no es pot saber si vas bé.`
    : `Portes ${e(desMonth)} de ${e(budgetTotal)} (${Math.round((desMonth / budgetTotal) * 100)} %) i el mes només va pel ${Math.round((dom / dim) * 100)} %. `
      + (pace > 1.15 && forecast > budgetTotal ? `Vas un ${Math.round((pace - 1) * 100)} % per sobre del ritme: si continues igual, acabaràs a uns ${e(forecast)}, per sobre del pressupost.`
        : pace > 1.15 ? `Vas per sobre del ritme per les despeses grans d'aquests dies, però si el dia a dia continua igual acabaràs a uns ${e(forecast)}, dins del pressupost.`
        : pace < 0.9 ? `Vas per sota del ritme previst: bona feina, previsió de ${e(forecast)} a final de mes.`
        : `Vas just al ritme previst (previsió ${e(forecast)}).`);
  const alerta = payday?.late
    ? `El cobrament del dia ${dmy(payday.date)} encara no està apuntat i tens ${e(c.saldo)} al compte. Si ja l'has rebut, apunta'l; si no, gasta només el necessari fins que arribi.`
    : payday && payday.daysUntil > 0 && !payday.enough
    ? `El saldo (${e(c.saldo)}) no arriba al cobrament del ${dmy(payday.date)}: al ritme del dia a dia necessites uns ${e(payday.need)} per als ${payday.daysUntil} dies que falten.`
    : payday && payday.daysUntil > 0 && c.saldo - payday.need < 40
    ? `Arribes just al cobrament del ${dmy(payday.date)}: ${e(c.saldo)} al compte i uns ${e(payday.need)} de dia a dia previst.`
    : !payday && c.saldo < projectedRest
    ? `El saldo (${e(c.saldo)}) no cobreix el que preveus gastar fins a final de mes (${e(projectedRest)}). Vigila: pots quedar en negatiu abans del pròxim ingrés.`
    : over.length ? `Has superat ${over.map((r) => `${r.cat} (${e(r.spent)} de ${e(r.budget)})`).join(' i ')}.`
    : risk.length ? `${risk[0].cat} creix massa ràpid: ${e(risk[0].spent)} gastats, previsió ${e(risk[0].forecast)} amb un pressupost de ${e(risk[0].budget)}.`
    : 'Cap desviació important avui.';
  const flexOver = cats.filter((r) => FLEX.has(r.cat) && r.budget > 0 && r.left > 0 && r.forecast > r.budget).sort((a, b) => (b.forecast - b.budget) - (a.forecast - a.budget))[0];
  const flexBlown = cats.filter((r) => FLEX.has(r.cat) && r.state === 'superat').sort((a, b) => a.left - b.left)[0];
  const weeksLeft = Math.max(1, Math.round((daysLeft + 1) / 7));
  const bigOf = (cat) => big.find((b) => b.cat === cat);
  const oportunitat = flexBlown
    ? `${flexBlown.cat} ja és ${e(-flexBlown.left)} per sobre del pressupost${bigOf(flexBlown.cat) ? `, sobretot per «${bigOf(flexBlown.cat).concept}» (${e(bigOf(flexBlown.cat).amount)})` : ''}. Fins a final de mes, plans de cost baix o compensa-ho a una altra categoria.`
    : flexOver
    ? `${flexOver.cat}: et queden ${e(Math.max(0, flexOver.left))} per a ${daysLeft + 1} dies. Posa't un màxim de ${e(Math.max(0, flexOver.left) / weeksLeft)} per setmana.`
    : repeated[0] ? `«${repeated[0].concept}» es repeteix (${repeated[0].n} vegades, ${e(repeated[0].total)} en 30 dies): és la despesa petita que més suma.`
    : "Mantén el ritme actual i aparta l'excedent a l'estalvi a final de mes.";
  const objectiu = vague.length >= 2
    ? `Reclassifica els ${vague.length} moviments poc clars («${vague.slice(0, 2).map((v) => v.concept).join('», «')}»…) perquè l'anàlisi sigui exacta.`
    : payday && payday.daysUntil > 0 && (dailyAllowance === null || payday.perDay < dailyAllowance) ? `Fins al cobrament del ${dmy(payday.date)}, com a màxim ${e(payday.perDay)} per dia.`
    : dailyAllowance !== null ? `Demà, com a màxim ${e(dailyAllowance)} de despesa (el que et toca per dia per acabar el mes dins del pressupost).`
    : 'Defineix el pressupost del mes.';

  return {
    today, dayOfMonth: dom, daysInMonth: dim, daysLeft, saldo: r2(c.saldo),
    day: { spent: sum(dayItems), items: dayItems },
    week: { spent: sum(inRange(weekFrom, today)), prevSpent: sum(inRange(addDays(weekFrom, -7), addDays(today, -7))) },
    month: { ing: ingMonth, des: desMonth, budget: budgetTotal, forecast, prevSame, prevTotal },
    cats, repeated, big, vague, dailyAllowance, payday, diagnosi, alerta, oportunitat, objectiu, missing,
  };
}
