// Capa de dades. Mode núvol (Supabase, amb login i sincronització) o mode local (només aquest dispositiu).
import { CONFIG } from './config.js';
import { DEFAULT_PROFILE } from './calc.js';

const CACHE_KEY = 'cf-state-v1';
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'id-' + Date.now() + '-' + Math.random().toString(16).slice(2));
const emptyState = () => ({ profile: null, years: {}, movements: [], budgets: {}, monthBudgets: {}, savings: {}, investments: [] });

export const cloudEnabled = !!(CONFIG.SUPABASE_URL && CONFIG.SUPABASE_ANON_KEY);

let sb = null;
async function client() {
  if (!sb) {
    const { createClient } = await import('https://esm.sh/@supabase/supabase-js@2');
    sb = createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true } });
  }
  return sb;
}

function check({ error }) { if (error) throw new Error(error.message || 'Error del servidor'); }

export const store = {
  state: emptyState(),
  user: null,
  listeners: new Set(),
  onChange(fn) { this.listeners.add(fn); },
  emit() { this.saveCache(); this.listeners.forEach((f) => f()); },
  cacheKey() { return CACHE_KEY + (this.user ? ':' + this.user.id : ':local'); },
  saveCache() { try { localStorage.setItem(this.cacheKey(), JSON.stringify(this.state)); } catch (e) { /* espai ple o privat */ } },
  readCache() { try { const s = localStorage.getItem(this.cacheKey()); return s ? JSON.parse(s) : null; } catch (e) { return null; } },

  // ---------- sessió
  async session() {
    if (!cloudEnabled) return null;
    const c = await client();
    const { data } = await c.auth.getSession();
    this.user = data.session?.user || null;
    return this.user;
  },
  async signIn(email, password) { const c = await client(); const r = await c.auth.signInWithPassword({ email, password }); check(r); this.user = r.data.user; },
  async signUp(email, password) {
    const c = await client(); const r = await c.auth.signUp({ email, password, options: { emailRedirectTo: location.origin + location.pathname } }); check(r);
    this.user = r.data.session ? r.data.user : null; return !!r.data.session;
  },
  async resetPassword(email) { const c = await client(); check(await c.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname })); },
  async signOut() { if (cloudEnabled) { const c = await client(); await c.auth.signOut(); } localStorage.removeItem(this.cacheKey()); this.user = null; this.state = emptyState(); },

  // ---------- càrrega
  async load() {
    const cached = this.readCache();
    if (cached) this.state = { ...emptyState(), ...cached };
    if (!cloudEnabled) return;
    const c = await client();
    const q = async (t) => { const r = await c.from(t).select('*'); check(r); return r.data; };
    const [profiles, years, movements, budgets, savings, investments, budgetMonths] = await Promise.all(['profiles', 'years', 'movements', 'budgets', 'savings', 'investments', 'budget_months'].map(q));
    const s = emptyState();
    if (profiles[0]) { const p = profiles[0]; s.profile = { cat_des: p.cat_des, cat_ing: p.cat_ing, llindar_verd: +p.llindar_verd, llindar_taronja: +p.llindar_taronja, avis_pres: +p.avis_pres, dia_cobrament: p.dia_cobrament ?? null }; }
    for (const y of years) s.years[y.year] = { est_inicial: +y.est_inicial, objectiu: +y.objectiu, saldo_inicial: +y.saldo_inicial, mes_inici: y.mes_inici };
    s.movements = movements.map((m) => ({ id: m.id, year: m.year, month: m.month, concept: m.concept, category: m.category, amount: +m.amount, created_at: m.created_at, occurred_at: m.occurred_at || null }));
    for (const b of budgets) (s.budgets[b.year] ||= {})[b.category] = +b.amount;
    for (const b of budgetMonths) ((s.monthBudgets[b.year] ||= {})[b.month] ||= {})[b.category] = +b.amount;
    for (const v of savings) (s.savings[v.year] ||= {})[v.month] = { aportacio: +v.aportacio, retirada: +v.retirada };
    s.investments = investments.map((v) => ({ id: v.id, year: v.year, producte: v.producte, invertit: v.invertit == null ? '' : +v.invertit, aportacions: v.aportacions == null ? '' : +v.aportacions, valor_actual: v.valor_actual == null ? '' : +v.valor_actual }));
    this.state = s;
    this.saveCache();
  },

  // Executa un canvi: primer al núvol (si n'hi ha), després a l'estat local
  async run(remote, local) {
    if (cloudEnabled && remote) { const c = await client(); await remote(c, this.user.id); }
    local(this.state);
    this.emit();
  },

  // ---------- perfil i anys
  setProfile(p) {
    return this.run(async (c, u) => check(await c.from('profiles').upsert({ user_id: u, ...p, updated_at: new Date().toISOString() })),
      (s) => { s.profile = { ...p }; });
  },
  setYear(year, y) {
    return this.run(async (c, u) => check(await c.from('years').upsert({ user_id: u, year, ...y })),
      (s) => { s.years[year] = { ...y }; });
  },

  // ---------- moviments
  addMovement(m) {
    const row = { id: uid(), created_at: new Date().toISOString(), ...m };
    return this.run(async (c, u) => check(await c.from('movements').insert({ user_id: u, ...row })),
      (s) => { s.movements.push(row); });
  },
  updateMovement(id, m) {
    return this.run(async (c, u) => check(await c.from('movements').update(m).eq('id', id).eq('user_id', u)),
      (s) => { const i = s.movements.findIndex((x) => x.id === id); if (i >= 0) s.movements[i] = { ...s.movements[i], ...m }; });
  },
  deleteMovement(id) {
    return this.run(async (c, u) => check(await c.from('movements').delete().eq('id', id).eq('user_id', u)),
      (s) => { s.movements = s.movements.filter((x) => x.id !== id); });
  },

  // ---------- pressupost i estalvis
  setBudget(year, category, amount) {
    return this.run(async (c, u) => check(await c.from('budgets').upsert({ user_id: u, year, category, amount })),
      (s) => { (s.budgets[year] ||= {})[category] = amount; });
  },
  // Pressupost propi d'un mes: es desen totes les categories, perquè el mes no depengui del general.
  setMonthBudgets(year, month, entries) {
    return this.run(async (c, u) => {
      if (entries.length) check(await c.from('budget_months').upsert(entries.map(([category, amount]) => ({ user_id: u, year, month, category, amount }))));
    }, (s) => { const o = ((s.monthBudgets ||= {})[year] ||= {}); o[month] = { ...(o[month] || {}), ...Object.fromEntries(entries) }; });
  },
  // Treu el pressupost propi d'un mes: torna a fer servir el general de l'any.
  clearMonthBudget(year, month) {
    return this.run(async (c, u) => check(await c.from('budget_months').delete().eq('user_id', u).eq('year', year).eq('month', month)),
      (s) => { if (s.monthBudgets?.[year]) delete s.monthBudgets[year][month]; });
  },
  setSaving(year, month, aportacio, retirada) {
    return this.run(async (c, u) => check(await c.from('savings').upsert({ user_id: u, year, month, aportacio, retirada })),
      (s) => { (s.savings[year] ||= {})[month] = { aportacio, retirada }; });
  },

  // ---------- inversions
  saveInvestment(v) {
    const row = { id: v.id || uid(), ...v };
    const db = { ...row, invertit: row.invertit === '' ? null : row.invertit, aportacions: row.aportacions === '' ? null : row.aportacions, valor_actual: row.valor_actual === '' ? null : row.valor_actual };
    return this.run(async (c, u) => check(await c.from('investments').upsert({ user_id: u, ...db })),
      (s) => { const i = s.investments.findIndex((x) => x.id === row.id); if (i >= 0) s.investments[i] = row; else s.investments.push(row); });
  },
  deleteInvestment(id) {
    return this.run(async (c, u) => check(await c.from('investments').delete().eq('id', id).eq('user_id', u)),
      (s) => { s.investments = s.investments.filter((x) => x.id !== id); });
  },

  // ---------- categories: canviar el nom actualitza moviments i pressupostos
  renameCategory(kind, oldName, newName) {
    const p = { ...this.state.profile }; const key = kind === 'des' ? 'cat_des' : 'cat_ing';
    p[key] = p[key].map((x) => (x === oldName ? newName : x));
    return this.run(async (c, u) => {
      check(await c.from('profiles').upsert({ user_id: u, ...p }));
      check(await c.from('movements').update({ category: newName }).eq('user_id', u).eq('category', oldName));
      if (kind === 'des') {
        const r = await c.from('budgets').select('*').eq('user_id', u).eq('category', oldName); check(r);
        for (const b of r.data) { check(await c.from('budgets').delete().eq('user_id', u).eq('year', b.year).eq('category', oldName)); check(await c.from('budgets').upsert({ ...b, category: newName })); }
        check(await c.from('budget_months').update({ category: newName }).eq('user_id', u).eq('category', oldName));
      }
    }, (s) => {
      s.profile = p;
      s.movements.forEach((m) => { if (m.category === oldName) m.category = newName; });
      for (const y of Object.keys(s.budgets)) if (oldName in s.budgets[y]) { s.budgets[y][newName] = s.budgets[y][oldName]; delete s.budgets[y][oldName]; }
      for (const y of Object.values(s.monthBudgets || {})) for (const o of Object.values(y)) if (oldName in o) { o[newName] = o[oldName]; delete o[oldName]; }
    });
  },

  // ---------- còpia de seguretat
  exportJSON() { return JSON.stringify({ app: 'control-financer', version: 1, exported_at: new Date().toISOString(), data: this.state }, null, 2); },
  async importJSON(text) {
    const j = JSON.parse(text); const d = j.data || j;
    if (!d.profile || !d.years) throw new Error('El fitxer no és una còpia vàlida');
    const s = { ...emptyState(), ...d };
    s.movements = s.movements.map((m) => ({ ...m, id: m.id || uid() }));
    s.investments = (s.investments || []).map((v) => ({ ...v, id: v.id || uid() }));
    // Les còpies de Performance Hub porten el pressupost de cada mes a budget_months.
    s.monthBudgets = d.monthBudgets || d.budget_months || {};
    await this.run(async (c, u) => {
      for (const t of ['movements', 'budgets', 'budget_months', 'savings', 'investments', 'years']) check(await c.from(t).delete().eq('user_id', u));
      check(await c.from('profiles').upsert({ user_id: u, ...s.profile }));
      const ys = Object.entries(s.years).map(([y, v]) => ({ user_id: u, year: +y, ...v }));
      if (ys.length) check(await c.from('years').insert(ys));
      if (s.movements.length) check(await c.from('movements').insert(s.movements.map((m) => ({ user_id: u, id: m.id, year: m.year, month: m.month, concept: m.concept, category: m.category, amount: m.amount, created_at: m.created_at || new Date().toISOString(), occurred_at: m.occurred_at || null }))));
      const bs = []; for (const [y, o] of Object.entries(s.budgets)) for (const [cat, a] of Object.entries(o)) bs.push({ user_id: u, year: +y, category: cat, amount: a });
      if (bs.length) check(await c.from('budgets').insert(bs));
      const bms = []; for (const [y, ms] of Object.entries(s.monthBudgets)) for (const [m, o] of Object.entries(ms)) for (const [cat, a] of Object.entries(o)) bms.push({ user_id: u, year: +y, month: +m, category: cat, amount: a });
      if (bms.length) check(await c.from('budget_months').insert(bms));
      const vs = []; for (const [y, o] of Object.entries(s.savings)) for (const [m, v] of Object.entries(o)) vs.push({ user_id: u, year: +y, month: +m, aportacio: v.aportacio || 0, retirada: v.retirada || 0 });
      if (vs.length) check(await c.from('savings').insert(vs));
      if (s.investments.length) check(await c.from('investments').insert(s.investments.map((v) => ({ user_id: u, ...v, invertit: v.invertit === '' ? null : v.invertit, aportacions: v.aportacions === '' ? null : v.aportacions, valor_actual: v.valor_actual === '' ? null : v.valor_actual }))));
    }, (st) => { Object.assign(st, s); });
  },
  async startFresh(year, month) {
    await this.setProfile({ ...DEFAULT_PROFILE });
    await this.setYear(year, { est_inicial: 0, objectiu: 0, saldo_inicial: 0, mes_inici: month });
  },
};
