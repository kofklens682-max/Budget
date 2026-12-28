'use strict';
/* Budget — shared state, helpers and UI building blocks.
   Loaded first. money.js, groups.js and schedule.js add pages to PAGES and handlers to ACTIONS;
   main.js starts the app. */

// ================= Constants =================
const KEY = 'budget-app-v1';
const APP_VERSION = 5;
const G = window.GLYPHS || {};
const CUR = { UZS: { seg: "so'm" }, USD: { seg: '$' } };
const OTHER = { UZS: 'USD', USD: 'UZS' };
const unit = (cur) => (cur === 'UZS' ? "so'm" : '$');
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MON = MONTHS.map((m) => m.slice(0, 3));
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DOW_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const WK = WEEK.map((d) => d.slice(0, 3));
const DAY_COLORS = ['#007AFF', '#34C759', '#FF9500', '#AF52DE', '#FF3B30', '#30B0C7', '#FF2D55']; // iPhone system colours (6 Nov 2026)
const NBSP = ' ';
const HEX = /^#[0-9a-f]{6}$/i;
const PALETTE = ['#34C759', '#00C7BE', '#30B0C7', '#32ADE6', '#007AFF', '#5856D6', '#AF52DE', '#FF2D55', '#FF3B30', '#FF9500', '#FFCC00', '#A2845E', '#8E8E93', '#636366'];
// colours saved before the iPhone palette are shown in the nearest iPhone colour
const LEGACY_C = { '#FFCC00': '#FFCC00', '#5856D6': '#5856D6', '#64748B': '#8E8E93', '#007AFF': '#007AFF', '#248A3D': '#34C759', '#FF9500': '#FF9500', '#5856D6': '#AF52DE', '#FF3B30': '#FF3B30', '#00C7BE': '#30B0C7', '#FF2D55': '#FF2D55' };
const fixC = (c) => LEGACY_C[String(c).toUpperCase()] || c;
const CAT_GLYPHS_OLD = ['briefcase', 'board', 'family', 'users', 'gift', 'laptop', 'store', 'refund', 'usercheck', 'coins', 'cart', 'utensils', 'coffee', 'car', 'bus', 'fuel', 'house', 'bolt', 'phone', 'shirt', 'pill', 'gradcap', 'book', 'sparkles', 'film', 'music', 'gamepad', 'dumbbell', 'scissors', 'baby', 'paw', 'wrench', 'handheart', 'tag', 'receipt', 'cake', 'plane', 'globe', 'umbrella', 'heart', 'star', 'box'];
const CAT_GLYPHS = window.ICON_SECTIONS ? [...new Set(window.ICON_SECTIONS.flatMap((x) => x[1]))].filter((g) => (window.GLYPHS_IOS && window.GLYPHS_IOS[g]) || G[g]) : CAT_GLYPHS_OLD;
const DEFAULT_CATS = {
  in: [
    { id: 'salary', name: 'Salary', g: 'briefcase', c: '#34C759' },
    { id: 'lessons', name: 'Lessons', g: 'board', c: '#007AFF' },
    { id: 'family', name: 'Family', g: 'family', c: '#FF9500' },
    { id: 'gift', name: 'Gift', g: 'gift', c: '#FF2D55' },
    { id: 'sidework', name: 'Side work', g: 'laptop', c: '#5856D6' },
    { id: 'business', name: 'Business', g: 'store', c: '#00C7BE' },
    { id: 'refund', name: 'Refund', g: 'refund', c: '#32ADE6' },
    { id: 'debt', name: 'Debt repaid', g: 'usercheck', c: '#AF52DE' },
    { id: 'other_in', name: 'Other', g: 'coins', c: '#8E8E93' },
  ],
  out: [
    { id: 'groceries', name: 'Groceries', g: 'cart', c: '#34C759' },
    { id: 'eating', name: 'Eating out', g: 'utensils', c: '#FF9500' },
    { id: 'transport', name: 'Transport', g: 'car', c: '#00C7BE' },
    { id: 'home', name: 'Home & rent', g: 'house', c: '#007AFF' },
    { id: 'bills', name: 'Bills', g: 'bolt', c: '#FFCC00' },
    { id: 'phone', name: 'Phone & net', g: 'phone', c: '#32ADE6' },
    { id: 'clothes', name: 'Clothes', g: 'shirt', c: '#AF52DE' },
    { id: 'health', name: 'Health', g: 'pill', c: '#FF3B30' },
    { id: 'education', name: 'Education', g: 'gradcap', c: '#5856D6' },
    { id: 'fun', name: 'Fun', g: 'sparkles', c: '#FF2D55' },
    { id: 'gifts', name: 'Gifts', g: 'gift', c: '#FF2D55' },
    { id: 'other_out', name: 'Other', g: 'box', c: '#8E8E93' },
  ],
};
const OTHER_CAT = { in: 'other_in', out: 'other_out' };
const ACC_KINDS = [
  { id: 'cash', name: 'Cash', g: 'cash' },
  { id: 'card', name: 'Card', g: 'card' },
  { id: 'bank', name: 'Bank', g: 'bank' },
  { id: 'wallet', name: 'Wallet', g: 'wallet' },
  { id: 'savings', name: 'Savings', g: 'safe' },
];
const GOAL_ICONS = [
  { id: 'target', c: '#FF3B30' }, { id: 'phone', c: '#007AFF' }, { id: 'laptop', c: '#5856D6' }, { id: 'car', c: '#00C7BE' },
  { id: 'plane', c: '#32ADE6' }, { id: 'house', c: '#FF9500' }, { id: 'gradcap', c: '#AF52DE' }, { id: 'gem', c: '#FF2D55' },
  { id: 'gift', c: '#FF2D55' }, { id: 'shield', c: '#34C759' }, { id: 'gamepad', c: '#636366' }, { id: 'star', c: '#FFCC00' },
];
const EMOJI_TO_ICON = { '🎯': 'target', '📱': 'phone', '💻': 'laptop', '🚗': 'car', '✈️': 'plane', '🏠': 'house', '🎓': 'gradcap', '💍': 'gem', '🎁': 'gift', '🛡️': 'shield', '🎮': 'gamepad', '⭐': 'star' };
const TRANSFER_C = '#8E8E93';
const PEOPLE_COLORS = ['#007AFF', '#34C759', '#FF9500', '#AF52DE', '#FF2D55', '#32ADE6', '#5856D6', '#00C7BE'];

// Interface chrome icons (tinted with the accent colour by their container)
const I = {
  settings: '<svg viewBox="0 0 24 24"><path d="M4 7h9M17.5 7H20M4 17h2.5M11 17h9"/><circle cx="15.2" cy="7" r="2.2"/><circle cx="8.8" cy="17" r="2.2"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  left: '<svg viewBox="0 0 24 24"><path d="m14.5 6-6 6 6 6"/></svg>',
  right: '<svg viewBox="0 0 24 24"><path d="m9.5 6 6 6-6 6"/></svg>',
  chev: '<svg class="chev" viewBox="0 0 24 24"><path d="m9 6 6 6-6 6"/></svg>',
  inArrow: '<svg viewBox="0 0 24 24"><path d="M17 7 7 17M7 9v8h8"/></svg>',
  outArrow: '<svg viewBox="0 0 24 24"><path d="M7 17 17 7M9 7h8v8"/></svg>',
  del: '<svg viewBox="0 0 24 24"><path d="M9 5h11v14H9l-6-7z"/><path d="m12.5 9.5 5 5M17.5 9.5l-5 5"/></svg>',
};

// ================= Helpers =================
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const pad2 = (n) => String(n).padStart(2, '0');
const iso = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const parseD = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const todayIso = () => iso(new Date());
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const daysBetween = (a, b) => Math.round((parseD(b) - parseD(a)) / 864e5);
const monthRange = (y, m) => [iso(new Date(y, m, 1)), iso(new Date(y, m + 1, 1))];
const ymNow = () => todayIso().slice(0, 7);
const ymShift = (ym, n) => { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`; };
const ymRange = (ym) => { const [y, m] = ym.split('-').map(Number); return monthRange(y, m - 1); };
const ymLabel = (ym, short) => { const [y, m] = ym.split('-').map(Number); return short ? MON[m - 1] : `${MONTHS[m - 1]} ${y}`; };
const hhmm = (min) => `${pad2(Math.floor(min / 60) % 24)}:${pad2(min % 60)}`;
const durText = (m) => { const h = Math.floor(m / 60), r = m % 60; return h ? (r ? `${h}h${pad2(r)}` : `${h}h`) : `${r}m`; };
const todayIdx = () => (new Date().getDay() + 6) % 7;
const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
const groupDigits = (s, sep) => s.replace(/\B(?=(\d{3})+(?!\d))/g, sep);
const ceilTo = (x, step) => Math.ceil(x / step) * step;
const roundCur = (n, cur) => (cur === 'USD' ? Math.round(n * 100) / 100 : Math.round(n));
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const reduceMotion = () => false; // 11 Nov 2026: Battery Saver reports "reduce motion"; the app keeps its movement (see style.css)
const buzz = () => { try { navigator.vibrate && navigator.vibrate(12); } catch (e) { /* no haptics */ } };

const ic = (g, c, cls = '') => `<span class="ic ${cls}" data-g="${g}" data-m="${(window.ICON_MOTION && window.ICON_MOTION[g]) || 'pulse'}" style="--c:${fixC(c)}"><svg viewBox="0 0 24 24" aria-hidden="true">${(window.GLYPHS_IOS && window.GLYPHS_IOS[g]) || G[g] || ''}</svg></span>`; // 4 Nov 2026: iPhone-style filled symbols (icons-ios.js)
const glyph = (g, cls = '') => `<svg class="gl ${cls}" viewBox="0 0 24 24" aria-hidden="true">${G[g] || ''}</svg>`;

function fmt(n, cur, o = {}) {
  const a = Math.abs(n);
  // (an amount that rounds to nothing — like −0.3 so'm left over from converting — has no sign)
  const zero = (cur === 'USD' ? Math.round(a * 100) : Math.round(a)) === 0;
  const neg = n < 0 && !zero;
  const sign = o.sign ? (n > 0 && !zero ? '+' : neg ? '−' : '') : (neg ? '−' : '');
  if (cur === 'USD') {
    const cents = Math.round(a * 100);
    let s = '$' + groupDigits(String(Math.floor(cents / 100)), ',');
    if (cents % 100 && !o.round) s += '.' + pad2(cents % 100);
    return sign + s;
  }
  return sign + groupDigits(String(Math.round(a)), NBSP) + (o.bare ? '' : NBSP + "so'm");
}
function compact(n, cur) {
  const a = Math.abs(n);
  const r1 = (x) => String(Math.round(x * 10) / 10);
  const s = a >= 1e9 ? r1(a / 1e9) + 'B' : a >= 1e6 ? r1(a / 1e6) + 'M' : a >= 1e3 ? r1(a / 1e3) + 'K' : r1(a);
  return (n < 0 ? '−' : '') + (cur === 'USD' ? '$' : '') + s;
}
const compactU = (n, cur) => compact(n, cur) + (cur === 'UZS' ? NBSP + "so'm" : '');

// Live formatting for amount fields: spaces between thousands, "," or "." as decimal point.
// (audit B13) "1,000" with no dot is one thousand, not 1.000; at most 12 digits before the point (more would print as 1e+21).
function typedAmount(raw, cur) {
  let s = String(raw);
  if (/,\d{3}(?!\d)/.test(s) && (!s.includes('.') || s.indexOf(',') < s.indexOf('.'))) s = s.replace(/,/g, ''); // ("1,000.50" too)
  let v = s.replace(/,/g, '.').replace(/[^\d.]/g, '');
  if (cur === 'UZS') v = v.replace(/\./g, '');
  else {
    const i = v.indexOf('.');
    if (i >= 0) v = v.slice(0, i + 1) + v.slice(i + 1).replace(/\./g, '').slice(0, 2);
  }
  v = v.replace(/^0+(?=\d)/, '');
  let [w, f] = v.split('.');
  if (w.length > 12) { w = w.slice(0, 12); v = w + (f !== undefined ? '.' + f : ''); }
  const shown = (w ? groupDigits(w, ' ') : f !== undefined ? '0' : '') + (f !== undefined ? '.' + f : '');
  return { shown, value: v && v !== '.' ? parseFloat(v) || 0 : 0 };
}
const shownAmount = (n, cur) => (n ? typedAmount(String(roundCur(n, cur)), cur).shown : '');
function rateText(amount, cur, toAmount, toCur) {
  if (cur === toCur) return '';
  const usd = cur === 'USD' ? amount : toAmount;
  const uzs = cur === 'UZS' ? amount : toAmount;
  return usd > 0 && uzs > 0 ? `1 $ = ${fmt(uzs / usd, 'UZS')}` : '';
}

function dayLabel(s) {
  const t = new Date();
  if (s === iso(t)) return 'Today';
  if (s === iso(addDays(t, -1))) return 'Yesterday';
  const d = parseD(s);
  return `${DOW[d.getDay()]}, ${d.getDate()} ${MON[d.getMonth()]}${d.getFullYear() === t.getFullYear() ? '' : ' ' + d.getFullYear()}`;
}
const longDate = (s) => { const d = parseD(s); return `${DOW[d.getDay()]}, ${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}`; };
const medDate = (s) => { const d = parseD(s); return `${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}`; };
const shortDate = (s) => { const d = parseD(s); return `${d.getDate()} ${MON[d.getMonth()]}`; };
function daysLeftText(n) {
  if (n < 0) return `${-n} day${n === -1 ? '' : 's'} ago`;
  if (n === 0) return 'today';
  if (n === 1) return '1 day left';
  if (n > 60) return `${Math.round(n / 30.44)} months left`;
  return `${n} days left`;
}
function niceScale(lo, hi, n) {
  if (hi - lo < 1e-9) hi = lo + 1;
  const raw = (hi - lo) / n, mag = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / mag;
  const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * mag;
  const nlo = Math.floor(lo / step + 1e-9) * step, nhi = Math.ceil(hi / step - 1e-9) * step;
  const ticks = [];
  for (let k = 0; nlo + k * step <= nhi + step / 2; k++) ticks.push(nlo + k * step);
  return { lo: nlo, hi: nhi, ticks };
}

// ================= Storage =================
const defaultAccounts = () => [
  { id: 'cash', name: 'Cash', kind: 'cash', color: '#34C759', opening: { UZS: 0, USD: 0 } },
  { id: 'card', name: 'Card', kind: 'card', color: '#007AFF', opening: { UZS: 0, USD: 0 } },
];
const FREE_ACT = () => ({ id: 'free', name: 'Free', color: '#8E8E93', kind: 'free', groupId: null });
const emptySchedule = () => ({ acts: [FREE_ACT()], days: Array.from({ length: 7 }, () => ({ start: 660, blocks: [] })), items: [] });
const defaultSettings = () => ({ currency: 'UZS', rate: null, theme: 'light', pin: null, lastBackup: null, reportSeen: null, schedView: 'day' });
const blank = () => ({ v: APP_VERSION, rev: 0, accounts: defaultAccounts(), cats: normCats(null), groups: [], schedule: emptySchedule(), tx: [], records: [], goals: [], settings: defaultSettings() });
// "Records": student payments that were already counted in your balance. They say who paid for which months, and never touch any total (bridge.js).
const normRecords = (rs) => (Array.isArray(rs) ? rs : []).filter((r) => r && r.id && typeof r.amount === 'number' && r.amount > 0 && /^\d{4}-\d{2}-\d{2}$/.test(r.date || '') && r.studentId).map((r) => ({ ...r, currency: 'UZS' }));

const validTx = (t) => t && t.id && typeof t.amount === 'number' && t.amount > 0 && CUR[t.currency] && /^\d{4}-\d{2}-\d{2}$/.test(t.date)
  && (t.type === 'in' || t.type === 'out' || (t.type === 'transfer' && CUR[t.toCurrency] && typeof t.toAmount === 'number'));
function normAccount(a) {
  const o = a.opening || {};
  return {
    id: String(a.id),
    name: String(a.name || 'Account').slice(0, 40),
    kind: ACC_KINDS.some((k) => k.id === a.kind) ? a.kind : 'wallet',
    color: HEX.test(a.color) ? a.color : '#8E8E93',
    opening: { UZS: Number(o.UZS) || 0, USD: Number(o.USD) || 0 },
    ...(a.closed === true ? { closed: true } : {}), // 10 Nov 2026: a closed account is hidden from Home and the pickers; its entries stay in History
  };
}
function normCats(c) {
  const out = {};
  for (const type of ['in', 'out']) {
    const list = c && Array.isArray(c[type])
      ? c[type].filter((x) => x && x.id && x.name).map((x) => ({ id: String(x.id), name: String(x.name).slice(0, 30), g: (G[x.g] || (window.GLYPHS_IOS && window.GLYPHS_IOS[x.g])) ? x.g : 'box', c: HEX.test(x.c) ? x.c : '#8E8E93' }))
      : [];
    out[type] = list.length ? list : DEFAULT_CATS[type].map((x) => ({ ...x }));
    if (!out[type].some((x) => x.id === OTHER_CAT[type])) out[type].push({ ...DEFAULT_CATS[type].find((x) => x.id === OTHER_CAT[type]) });
  }
  return out;
}
function normGroups(gs) {
  return (Array.isArray(gs) ? gs : []).filter((g) => g && g.id && g.name).map((g) => ({
    id: String(g.id),
    name: String(g.name).slice(0, 30),
    color: HEX.test(g.color) ? g.color : '#007AFF',
    fee: g.fee && Number(g.fee.amount) > 0 && CUR[g.fee.currency] ? { amount: Number(g.fee.amount), currency: g.fee.currency } : null,
    students: (Array.isArray(g.students) ? g.students : []).filter((s) => s && s.id && s.name).map((s) => ({ id: String(s.id), name: String(s.name).slice(0, 40), ...(s.tid ? { tid: String(s.tid) } : {}), ...(s.gone ? { gone: true } : {}), ...(s.left ? { left: true } : {}), ...(s.orphan ? { orphan: true } : {}), ...(s.orphanOk ? { orphanOk: true } : {}) })),
    createdAt: g.createdAt || Date.now(),
    ...(g.tid ? { tid: String(g.tid) } : {}), ...(g.gone ? { gone: true } : {}), ...(g.orphan ? { orphan: true } : {}), ...(g.orphanOk ? { orphanOk: true } : {}), // link to the Teacher app's group (bridge.js)
  }));
}
function normSchedule(s) {
  if (!s || !Array.isArray(s.days) || s.days.length !== 7 || !Array.isArray(s.acts)) return emptySchedule();
  const acts = s.acts.filter((a) => a && a.id && a.name).map((a) => ({
    id: String(a.id),
    name: String(a.name).slice(0, 30),
    color: HEX.test(a.color) ? a.color : '#8E8E93',
    kind: a.id === 'free' ? 'free' : a.kind === 'lesson' ? 'lesson' : 'other',
    groupId: a.groupId ? String(a.groupId) : null,
    ...(a.solo ? { solo: 1 } : {}), // a lesson with one student, made here
    ...(HEX.test(a.sc) ? { sc: a.sc } : {}), // 25 Dec 2026: its color in the schedule
  }));
  if (!acts.some((a) => a.id === 'free')) acts.unshift(FREE_ACT());
  const ids = new Set(acts.map((a) => a.id));
  const days = s.days.map((d) => ({
    start: clamp(Math.round(Number(d && d.start) || 660), 0, 1435),
    blocks: (d && Array.isArray(d.blocks) ? d.blocks : []).filter((b) => b && b.id && b.dur > 0)
      .map((b) => {
        const r = { id: String(b.id), act: ids.has(b.act) ? b.act : 'free', dur: clamp(Math.round(b.dur), 5, 1440) };
        // 11 Dec 2026: commute inside the block (minutes before / after the activity itself; dur is the whole block)
        const pre = Math.round(Number(b.pre) || 0), post = Math.round(Number(b.post) || 0);
        if (r.act !== 'free' && pre >= 0 && post >= 0 && pre + post > 0 && pre + post <= r.dur - 5) { if (pre) r.pre = pre; if (post) r.post = post; }
        return r;
      }),
  }));
  const items = (Array.isArray(s.items) ? s.items : itemsFromDays(days, acts)).map((x) => normItem(x, ids)).filter(Boolean);
  if (!Array.isArray(s.items)) for (let i = acts.length - 1; i > 0; i--) if (acts[i].kind === 'other' && isTravel(acts[i].name) && !items.some((b) => b.a === acts[i].id)) acts.splice(i, 1); // all its blocks became parts of others
  return { acts, days, items, ...(s.last ? { last: String(s.last) } : {}) };
}
/* 25 Dec 2026 (new schedule): S.schedule.items = the blocks. One block = { id, a: activity, d: weekday 0-6, date: '' (every week) or
   'yyyy-mm-dd' (only once), f: start of the whole block in minutes, p: parts in time order [{ n, m } | { m, main: 1 }],
   off: dates on which the weekly block does not happen }. S.schedule.days (the old form) is written on every save from the weekly
   blocks, so an older version of the app, or an old backup, still opens. */
const itMain = (b) => b.p.findIndex((x) => x.main);
const itSum = (p) => p.reduce((s, x) => s + x.m, 0);
const itFrom = (b) => b.f + itSum(b.p.slice(0, itMain(b))); // when the activity itself starts (without travel before it)
const itLen = (b) => b.p[itMain(b)].m;
function normItem(x, ids) {
  if (!x || !x.id || x.a === 'free' || !ids.has(x.a) || !(x.d >= 0 && x.d <= 6) || !Array.isArray(x.p)) return null;
  const DK = /^\d{4}-\d{2}-\d{2}$/, old = iso(addDays(new Date(), -120)); let seen = false;
  const p = x.p.filter((q) => q && Number(q.m) > 0).map((q) => { const m = clamp(Math.round(Number(q.m)), 5, 1440); if (q.main && !seen) { seen = true; return { m, main: 1 }; } return { n: String(q.n || 'Part').slice(0, 24), m }; });
  if (!seen || (x.date && (!DK.test(x.date) || x.date < old))) return null;
  return { id: String(x.id), a: x.a, d: Math.round(x.d), date: x.date || '', f: clamp(Math.round(Number(x.f) || 0), 0, 1435), p, off: (Array.isArray(x.off) ? x.off : []).filter((k) => DK.test(k) && k >= old) };
}
// From the old form. A travel block that touches your own activity (University) becomes a part of it: one block, as you asked.
const isTravel = (n) => /travel|commut|\broad\b|\bway\b|дорог|yo['‘’]?l\b/i.test(n || '');
function itemsFromDays(days, acts) {
  const out = [], A = (id) => acts.find((a) => a.id === id) || {}, trav = (id) => A(id).kind === 'other' && isTravel(A(id).name);
  days.forEach((d, di) => {
    let t = d.start; const l = [];
    d.blocks.forEach((b) => { if (b.act !== 'free') l.push({ id: b.id, a: b.act, d: di, date: '', f: t, p: [...(b.pre ? [{ n: 'Travel', m: b.pre }] : []), { m: b.dur - (b.pre || 0) - (b.post || 0), main: 1 }, ...(b.post ? [{ n: 'Travel', m: b.post }] : [])], off: [] }); t += b.dur; });
    for (let i = 0; i < l.length; i++) {
      const b = l[i]; if (!trav(b.a) || b.p.length > 1) continue;
      const own = (x) => x && A(x.a).kind === 'other' && !trav(x.a), prev = l[i - 1], nx = l[i + 1];
      if (own(prev) && prev.f + itSum(prev.p) === b.f) { prev.p.push({ n: 'Travel', m: b.p[0].m }); l.splice(i--, 1); } else if (own(nx) && b.f + b.p[0].m === nx.f) { nx.f = b.f; nx.p.unshift({ n: 'Travel', m: b.p[0].m }); l.splice(i--, 1); }
    }
    out.push(...l);
  });
  return out;
}
function daysFromItems(s) {
  return s.days.map((_, di) => {
    const l = s.items.filter((b) => !b.date && b.d === di).sort((a, b) => a.f - b.f), blocks = []; let t = l.length ? l[0].f : 660; const start = t;
    l.forEach((b) => {
      const end = Math.min(1440, b.f + itSum(b.p)), from = Math.max(t, b.f); if (end - from < 5) return; // hidden under another block: the old form has no overlaps
      if (from > t) blocks.push({ id: b.id + 'f', act: 'free', dur: from - t });
      const nb = { id: b.id, act: b.a, dur: end - from }, pre = itSum(b.p.slice(0, itMain(b))), post = itSum(b.p.slice(itMain(b) + 1));
      if (from === b.f && end === b.f + itSum(b.p)) { if (pre) nb.pre = pre; if (post) nb.post = post; }
      blocks.push(nb); t = end;
    });
    return { start, blocks };
  });
}
function normalize(d) {
  const b = blank();
  if (!d || typeof d !== 'object') return b;
  let accounts = Array.isArray(d.accounts) ? d.accounts.filter((a) => a && a.id).map(normAccount) : [];
  if (!accounts.length) accounts = defaultAccounts();
  if (accounts.every((a) => a.closed)) delete accounts[0].closed; // there is always one open account to put money in
  const ids = new Set(accounts.map((a) => a.id));
  const first = accounts[0].id;
  const groups = normGroups(d.groups);
  const gids = new Set(groups.map((g) => g.id));
  const tx = (Array.isArray(d.tx) ? d.tx : []).filter(validTx).map((t) => {
    const r = { ...t };
    if (!ids.has(r.account)) r.account = first;            // entries from version 1 had no account
    if (r.type === 'transfer' && !ids.has(r.toAccount)) r.toAccount = first;
    if (r.type !== 'in' || !gids.has(r.groupId)) { delete r.groupId; delete r.studentId; delete r.forMonth; }
    else if (!/^\d{4}-\d{2}$/.test(r.forMonth || '')) r.forMonth = r.date.slice(0, 7);
    // "Every month" entries: the original keeps repeat/repeatDay/repeatNext; copies point back with fromRepeat.
    if (r.repeat !== 'monthly' || r.type === 'transfer' || r.groupId || !/^\d{4}-\d{2}-\d{2}$/.test(r.repeatNext || '')) { delete r.repeat; delete r.repeatNext; delete r.repeatDay; }
    else r.repeatDay = clamp(Math.round(Number(r.repeatDay)) || Number(r.date.slice(8)), 1, 31);
    if (typeof r.fromRepeat !== 'string') delete r.fromRepeat;
    return r;
  });
  const goals = (Array.isArray(d.goals) ? d.goals : []).filter((g) => g && g.id && g.name && CUR[g.currency]).map((g) => {
    // open: saving with no set amount or date — it keeps collecting until money is taken out
    const open = g.open === true, r = {
      ...g,
      icon: G[g.icon] ? g.icon : EMOJI_TO_ICON[g.emoji] || 'target',
      target: !open && Number(g.target) > 0 ? Number(g.target) : 0,
      deadline: open ? '' : /^\d{4}-\d{2}-\d{2}$/.test(g.deadline || '') ? g.deadline : iso(addDays(new Date(), 365)), // (a dated goal without a date would break the lists)
      auto: clamp(Math.round(Number(g.auto) * 2) / 2 || 0, 0, 100), // Split money in: % of every money in (steps of 2.5)
      // (one damaged line would turn every total into NaN). Each line is kept whole with its links: txId (paid by an entry),
      // auto (Split money in from an entry), spent (taken by an entry), pair (a move between goals), left (10 Nov 2026: the
      // "Left over" line made when an entry finished the goal, so deleting that entry puts it back).
      contribs: (Array.isArray(g.contribs) ? g.contribs : []).filter((c) => c && Number.isFinite(c.amount)),
    };
    if (!open) delete r.open;
    if (r.apart !== true) delete r.apart;
    if (typeof r.paused !== 'string' || r.paused.length !== 10) delete r.paused; // 17 Nov 2026: the day a goal was paused
    return r;
  });
  const schedule = normSchedule(d.schedule);
  schedule.acts.forEach((a) => { if (a.groupId && !gids.has(a.groupId)) a.groupId = null; });
  return { v: APP_VERSION, rev: Math.max(0, Math.round(Number(d.rev)) || 0), accounts, cats: normCats(d.cats), groups, schedule, tx, records: normRecords(d.records), goals, settings: Object.assign(defaultSettings(), d.settings || {}) };
}
// Opens from the quick copy (localStorage); main.js then checks the second copy (keep.js).
let hadQuick = false;
function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) { const d = normalize(JSON.parse(raw)); hadQuick = true; return d; }
  } catch (e) { window.quickBad = true; /* damaged: the second copy takes over */ }
  return blank();
}
let S = load();
let topRev = S.rev; // highest save number so far: a fresh start (Erase, a restored backup) still counts as newest
let persistAsked = false;
function save() {
  stampRates();
  if (S.schedule && S.schedule.items) S.schedule.days = daysFromItems(S.schedule);
  S.rev = Math.max(S.rev || 0, topRev) + 1;
  topRev = S.rev;
  const json = JSON.stringify(S);
  try { localStorage.setItem(KEY, json); quickFailed = false; } catch (e) { quickFailed = true; }
  keepSoon(S.rev, json, quickFailed);
  if (window.Acct) Acct.changed(); // the online copy follows (account.js)
  if (!persistAsked && navigator.storage && navigator.storage.persist) { persistAsked = true; navigator.storage.persist().catch(() => {}); }
}

// ================= Derived data =================
const cat = (type, id) => S.cats[type].find((c) => c.id === id) || S.cats[type].find((c) => c.id === OTHER_CAT[type]) || DEFAULT_CATS[type][DEFAULT_CATS[type].length - 1];
const acc = (id) => S.accounts.find((a) => a.id === id) || S.accounts[0];
// The accounts you can still use (closed ones keep their entries in History, but are not offered anywhere). Never empty (normalize).
const openAccs = () => { const l = S.accounts.filter((a) => !a.closed); return l.length ? l : S.accounts.slice(0, 1); };
const isOpenAcc = (id) => openAccs().some((a) => a.id === id);
const accKind = (a) => ACC_KINDS.find((k) => k.id === a.kind) || ACC_KINDS[3];
const accIc = (a, cls = '') => ic(accKind(a).g, a.color, cls);
const grp = (id) => (id ? S.groups.find((g) => g.id === id) || null : null);
const goalIcon = (g) => { const x = GOAL_ICONS.find((i) => i.id === g.icon) || GOAL_ICONS[0]; return g && HEX.test(g.color || '') ? { ...x, c: g.color } : x; }; // 18 Nov: a goal may have its own color (Settings > Look > Colors)
// Dates are "YYYY-MM-DD", so plain comparison sorts them (much faster than localeCompare).
const cmpDate = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
const sortTx = (a, b) => cmpDate(b, a) || (b.createdAt || 0) - (a.createdAt || 0);

function badgeText(name) {
  const w = name.trim().split(/\s+/).filter(Boolean);
  if (w.length > 1) return w.slice(0, 3).map((x) => [...x][0]).join('').toUpperCase();
  return name.length <= 5 ? name : name.slice(0, 3);
}
function grpBadge(g, cls = '') {
  const t = badgeText(g.name);
  const fs = t.length <= 2 ? 15 : t.length === 3 ? 13 : 11;
  return `<span class="ic badge ${cls}" style="--c:${g.color};--fs:${fs}px">${esc(t)}</span>`;
}

// How an entry changes the total amount of one currency (transfers only matter when they exchange).
function delta(t, cur) {
  if (t.type === 'in') return t.currency === cur ? t.amount : 0;
  if (t.type === 'out') return t.currency === cur ? -t.amount : 0;
  return (t.currency === cur ? -t.amount : 0) + (t.toCurrency === cur ? t.toAmount : 0);
}
function accDelta(t, id, cur) {
  let v = 0;
  if (t.account === id && t.currency === cur) v += t.type === 'in' ? t.amount : -t.amount;
  if (t.type === 'transfer' && t.toAccount === id && t.toCurrency === cur) v += t.toAmount;
  return v;
}
// While a page is being drawn the data can't change, so totals are worked out once per draw
// (render() turns this on): all balances in one pass, entries sorted by date once, and period
// totals read only the entries of that period.
let memo = null;
const memoize = (key, f) => { if (!memo) return f(); if (!(key in memo)) memo[key] = f(); return memo[key]; };
const byDate = () => memoize('byDate', () => S.tx.slice().sort(cmpDate));
function firstOnOrAfter(list, date) {
  let lo = 0, hi = list.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (list[m].date < date) lo = m + 1; else hi = m; }
  return lo;
}
const txBetween = (from, to) => { if (!memo) return S.tx; const l = byDate(); return l.slice(firstOnOrAfter(l, from), firstOnOrAfter(l, to)); };
function sums() {
  return memoize('sums', () => {
    const bal = { UZS: 0, USD: 0 }, accs = {}, used = { UZS: false, USD: false };
    for (const a of S.accounts) {
      accs[a.id] = { UZS: a.opening.UZS || 0, USD: a.opening.USD || 0 };
      for (const c of ['UZS', 'USD']) { bal[c] += accs[a.id][c]; if (a.opening[c]) used[c] = true; }
    }
    for (const t of S.tx) {
      const from = accs[t.account];
      used[t.currency] = true;
      if (t.type === 'in') { bal[t.currency] += t.amount; if (from) from[t.currency] += t.amount; continue; }
      bal[t.currency] -= t.amount;
      if (from) from[t.currency] -= t.amount;
      if (t.type === 'transfer') {
        const to = accs[t.toAccount];
        used[t.toCurrency] = true;
        bal[t.toCurrency] += t.toAmount;
        if (to) to[t.toCurrency] += t.toAmount;
      }
    }
    return { bal, accs, used };
  });
}
const openingTotal = (cur) => S.accounts.reduce((a, x) => a + (x.opening[cur] || 0), 0);
// (dollars add up with tiny float crumbs — 0.1 + 0.2 − 0.3 — so balances are rounded to the cent)
const balance = (cur) => roundCur(memo ? sums().bal[cur] : S.tx.reduce((a, t) => a + delta(t, cur), openingTotal(cur)), cur);
const accBalance = (id, cur) => roundCur(memo && sums().accs[id] ? sums().accs[id][cur] : S.tx.reduce((a, t) => a + accDelta(t, id, cur), acc(id).opening[cur] || 0), cur);
const usesCur = (cur) => (memo ? sums().used[cur] : S.tx.some((t) => t.currency === cur || (t.type === 'transfer' && t.toCurrency === cur)) || S.accounts.some((a) => a.opening[cur]));
// Money in and out between two dates, both currencies added together in `cur` (see conv).
function totals(cur, from, to) {
  let i = 0, o = 0;
  for (const t of txBetween(from, to)) {
    if (t.date < from || t.date >= to) continue;
    if (t.loan) continue; // lent / borrowed money is not income or spending (js/loans.js)
    if (t.type === 'in') i += convT(t, cur);
    else if (t.type === 'out') o += convT(t, cur);
  }
  return { in: i, out: o };
}
// ================= One currency for everything =================
// Amounts are shown in the currency chosen (UI.cur: the so'm / $ switch on Overview and Stats, and
// in Settings). Both currencies are added together in it — the other one at the dollar rate (the
// bank's, see rate.js). Entries keep the currency they were written in.
const somRate = () => (S.settings.rate > 0 ? S.settings.rate : 0);
function conv(v, from, to = UI.cur) {
  if (!v || from === to) return v;
  const r = somRate();
  if (!r) return 0; // no rate yet: the other currency can't be counted
  return from === 'USD' ? v * r : v / r;
}
// 11 Nov 2026 (audit B2): every entry remembers the dollar rate of the day it was written (t.rate). The months that are over are
// counted at their own rate, so last month's "Money in / out" no longer changes each time the rate moves. This month, and what you
// HAVE now (balances), still use today's rate. Entries from before this change get today's rate once, and keep it.
function convT(t, to = UI.cur) {
  const v = t.amount, from = t.currency; if (!v || from === to) return v;
  const r = t.rate > 0 && (t.date || '').slice(0, 7) < todayIso().slice(0, 7) ? t.rate : somRate();
  if (!r) return 0;
  return from === 'USD' ? v * r : v / r;
}
function stampRates() { const r = somRate(); if (!r) return; for (const t of S.tx) if (!(t.rate > 0)) t.rate = r; }
const inSom = (v, cur) => conv(v, cur, 'UZS');
const fmtIn = (v, from, o) => fmt(conv(v, from), UI.cur, o);
// The currency an amount kept in `from` is shown in: the chosen one, or its own while there's no rate.
const dispCur = (from) => (from === UI.cur || somRate() ? UI.cur : from);
// Like fmtIn, but never shows 0 for lack of a rate (goals, where each envelope has its own currency).
const fmtG = (v, from, o) => { const d = dispCur(from); return fmt(conv(v, from, d), d, o); };
const deltaIn = (t, cur = UI.cur) => conv(delta(t, 'UZS'), 'UZS', cur) + conv(delta(t, 'USD'), 'USD', cur);
const balanceIn = (cur = UI.cur) => conv(balance('UZS'), 'UZS', cur) + conv(balance('USD'), 'USD', cur);
const accBalanceIn = (id, cur = UI.cur) => conv(accBalance(id, 'UZS'), 'UZS', cur) + conv(accBalance(id, 'USD'), 'USD', cur);
const savedInGoalsIn = (cur = UI.cur) => S.goals.reduce((a, g) => a + conv(goalSaved(g), g.currency, cur), 0);
// Goals left out of the total (goal.apart): the money stays in the goal, but the big total on
// Overview (and its chart) doesn't count it.
const apartIn = (cur = UI.cur) => S.goals.reduce((a, g) => a + (g.apart ? conv(goalSaved(g), g.currency, cur) : 0), 0);
// Both currencies in use but no rate to add them up with.
const needsRate = () => !somRate() && usesCur('UZS') && usesCur('USD');
const goalSaved = (g) => g.contribs.reduce((a, c) => a + c.amount, 0);
const savedInGoals = (cur) => S.goals.filter((g) => g.currency === cur).reduce((a, g) => a + goalSaved(g), 0);
const freeMoney = (cur) => balance(cur) - savedInGoals(cur); // not set aside for any goal
const hasDemo = () => S.tx.some((t) => t.demo) || S.goals.some((g) => g.demo);
const hasAnything = () => S.tx.length > 0 || S.accounts.some((a) => a.opening.UZS || a.opening.USD);
function personColor(name) {
  let h = 0;
  for (const ch of name.toLowerCase()) h = (h * 31 + ch.codePointAt(0)) >>> 0;
  return PEOPLE_COLORS[h % PEOPLE_COLORS.length];
}
const letterTile = (name, color, cls = '') => `<span class="ic letter ${cls}" style="--c:${color}">${esc(([...name.trim()][0] || '?').toUpperCase())}</span>`;

// ================= UI state =================
const HIST_PAGE = 60; // History draws this many entries at a time
const UI = {
  tab: 'home', cur: S.settings.currency, range: '3M',
  hView: 'entries', hType: 'all', hCur: 'all', hAcc: 'all', hGroup: 'all', q: '', hLimit: HIST_PAGE,
  calYm: ymNow(), calDay: todayIso(), calYear: null, calFade: false,
  period: 'month', offset: 0, gMonth: ymNow(),
  sView: S.settings.schedView === 'week' ? 'week' : 'day', sDay: todayIdx(), sDir: 0, lastAct: null,
  lastType: 'in', lastAcc: { in: null, out: null },
  flashId: null, heroShown: {},
};

// ================= Small components =================
// Segmented control buttons. The rounded "thumb" slides from the previous choice to the new one.
const segMem = {};
function segButtons(act, items, current) {
  const i = items.findIndex(([v]) => v === current);
  const from = segMem[act] != null && segMem[act] >= 0 ? segMem[act] : i;
  segMem[act] = i;
  const thumb = i >= 0 ? `<i class="seg-thumb" style="--n:${items.length};--i:${i};--from:${from}"></i>` : '';
  return thumb + items.map(([v, label]) => `<button data-act="${act}" data-v="${v}" class="${current === v ? 'on' : ''}">${label}</button>`).join('');
}
const curItems = [['UZS', "so'm"], ['USD', '$']];
const curSeg = () => `<div class="seg sm">${segButtons('cur', curItems, UI.cur)}</div>`;

function ring(pct, size, stroke, inner, done) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r, off = c * (1 - clamp(pct, 0, 100) / 100);
  return `<div class="ring" style="width:${size}px;height:${size}px"><svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" style="transform:rotate(-90deg)"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${done ? 'color-mix(in srgb, var(--good) 18%, transparent)' : 'var(--accent-soft)'}" stroke-width="${stroke}"/>${pct > 0 ? `<circle class="ring-prog" style="--c:${c.toFixed(2)}" cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${done ? 'var(--good)' : 'var(--accent)'}" stroke-width="${stroke}" stroke-linecap="round" stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${off.toFixed(2)}"/>` : ''}</svg><div class="ring-txt">${inner}</div></div>`;
}
const swatches = (act, current) => `<div class="swatches">${PALETTE.map((c) => `<button class="${current === c ? 'on' : ''}" data-act="${act}" data-v="${c}" style="--c:${c}" aria-label="Colour"></button>`).join('')}</div>`;

// Smoothly counts a number up/down inside an element.
function countUp(el, from, to, render, dur = 700) {
  if (!el) return;
  if (from === to || reduceMotion()) { el.innerHTML = render(to); return; }
  const t0 = performance.now();
  const step = (now) => {
    const p = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - p, 3);
    el.innerHTML = render(from + (to - from) * e);
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// ================= Sheets =================
let sheet = null;
let pendingReload = false;
function sheetHead(title, left, right) {
  return `<div class="sheet-grab"><i></i></div><div class="sheet-head"><div class="l">${left || ''}</div><h3>${title}</h3><div class="r">${right || ''}</div></div>`;
}
// 11 Nov 2026 (user: "I open Settings, then Split money in, I go back and the whole Settings closes"): a page opened inside an open
// sheet is a STEP. The phone's Back (button or swipe) goes one step back; a button that opens a page already under this one goes back
// to it; Done / pull down / tap outside close everything. sheetSteps = the pages of the open sheet, oldest first.
let sheetSteps = [], sheetSkip = 0;
const sheetKey = (html) => { const m = /<h3[^>]*>([\s\S]*?)<\/h3>/.exec(html); return (m && m[1].replace(/<[^>]+>/g, '').trim()) || 'detail'; };
function openSheet(html, mount) {
  if (sheet) {
    const key = sheetKey(html), at = sheetSteps.findIndex((p) => p.key === key), last = sheetSteps.length - 1;
    if (at >= 0 && at < last) { sheetSteps.length = at + 1; sheetSteps[at] = { key, html, mount }; if (history.state && history.state.sheet === sheet.hid) { sheetSkip++; history.go(at - last); } } // back to a page under this one
    else if (at === last && at >= 0) sheetSteps[at] = { key, html, mount }; // the same page again
    else { sheetSteps.push({ key, html, mount }); if (history.state && history.state.sheet === sheet.hid) history.pushState({ tab: UI.tab, sheet: sheet.hid, step: sheetSteps.length - 1 }, ''); } // one step deeper
    // Swap the content of the open sheet with a soft cross-fade.
    sheet.sh.innerHTML = html;
    sheet.sh.classList.remove('swap');
    void sheet.sh.offsetWidth;
    sheet.sh.classList.add('swap');
    mount && mount(sheet.sh);
    const b = $('.sheet-body', sheet.sh);
    if (b) b.scrollTop = 0;
    return;
  }
  const root = $('#sheet-root');
  const ov = document.createElement('div');
  ov.className = 'overlay';
  ov.dataset.act = 'close-sheet';
  const sh = document.createElement('div');
  sh.className = 'sheet';
  sh.setAttribute('role', 'dialog');
  sh.setAttribute('aria-modal', 'true');
  sh.innerHTML = html;
  root.append(ov, sh);
  sheet = { ov, sh, hid: uid(), dirty: false };
  // 14 Dec: a form (it has a Save button) with something typed or changed keeps it: only Save or Cancel close it without asking
  const mark = () => { if (sheet && sheet.sh === sh) sheet.dirty = true; };
  sh.addEventListener('input', mark); sh.addEventListener('change', mark);
  ov.removeAttribute('data-act');
  ov.addEventListener('click', (e) => { e.stopPropagation(); if (sheetDirty()) Motion.ask().then((ok) => { if (ok) closeSheet(); }); else closeSheet(); });
  ov.addEventListener('touchmove', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false }); // the dim layer never scrolls the page
  if (window.Motion && Motion.guard) Motion.guard(sh); // 23 Dec: a tap before motion.js has loaded
  sheetSteps = [{ key: sheetKey(html), html, mount }];
  requestAnimationFrame(() => requestAnimationFrame(() => { ov.classList.add('show'); sh.classList.add('show'); }));
  history.pushState({ tab: UI.tab, sheet: sheet.hid, step: 0 }, '');
  // (The page behind isn't locked with overflow: hidden — that made the whole page lay itself out
  // again on every open and close. The dimmed layer takes the touches instead.)
  bindSheetGestures(sh, ov);
  mount && mount(sh);
}
function refreshSheet(html, mount) {
  if (!sheet) return;
  const b = $('.sheet-body', sheet.sh), top = b ? b.scrollTop : 0;
  if (sheetSteps.length) sheetSteps[sheetSteps.length - 1] = { key: sheetSteps[sheetSteps.length - 1].key, html, mount }; // the step keeps its newest content
  sheet.sh.innerHTML = html;
  mount && mount(sheet.sh);
  const nb = $('.sheet-body', sheet.sh);
  if (nb) nb.scrollTop = top;
}
// 14 Dec: "changed" = something was typed or chosen in a form that has a Save button (Settings switches save at once: they never ask)
function sheetDirty() { return !!(sheet && sheet.dirty && sheetSteps.some((p) => /data-act="[a-z0-9-]*save/.test(p.html))); }
function closeSheet() {
  if (!sheet) return;
  sheet.going = true; // closed by the app (Save, Cancel, Done...): the Back step that follows must not ask
  if (history.state && history.state.sheet === sheet.hid) history.go(-((history.state.step || 0) + 1)); // every step of this sheet at once
  else closeSheetNow();
}
function closeSheetNow() {
  if (!sheet) return;
  const { ov, sh } = sheet;
  sheet = null; sheetSteps = [];
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  sh.classList.remove('dragging');
  sh.style.transform = '';
  ov.style.opacity = '';
  ov.classList.remove('show');
  sh.classList.remove('show');
  setTimeout(() => { ov.remove(); sh.remove(); }, 450);
}
// Pull a sheet down to close it — from anywhere inside it, as long as its content is scrolled to
// the top (like iOS). A quick flick closes it too. Mouse users can drag the top bar.
function bindSheetGestures(sh, ov) {
  let x0 = 0, y0 = null, t0 = 0, dy = 0, mode = null;
  const skip = (el) => el.closest('input, textarea, select, .drag, .switch, .tbtn');
  const begin = (x, y, target) => {
    if (skip(target)) return;
    const body = $('.sheet-body', sh);
    const inBody = body && body.contains(target);
    if (inBody && body.scrollTop > 2) return; // content is scrolled: let it scroll back up first
    const ae = document.activeElement;
    if (inBody && ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName) && body.contains(ae)) return; // typing: only the top bar closes the sheet
    x0 = x; y0 = y; t0 = performance.now(); dy = 0; mode = null; band = sheetDirty();
  };
  const follow = (x, y, e) => {
    if (y0 === null) return;
    const ddx = x - x0, ddy = y - y0;
    if (!mode) {
      if (Math.abs(ddx) < 8 && Math.abs(ddy) < 8) return;
      mode = ddy > 0 && Math.abs(ddy) > Math.abs(ddx) * 1.2 ? 'drag' : 'none';
      if (mode === 'drag') sh.classList.add('dragging');
    }
    if (mode !== 'drag') return;
    if (e.cancelable) e.preventDefault();
    dy = Math.max(0, ddy);
    if (band) { sh.style.transform = `translateY(${Motion.band(dy)}px)`; return; } // typed data: it only gives a little
    sh.style.transform = `translateY(${dy}px)`;
    ov.style.opacity = String(Math.max(0.15, 1 - dy / (sh.offsetHeight || 600)));
  };
  let band = false;
  const release = () => {
    if (y0 === null) return;
    const wasDrag = mode === 'drag';
    const speed = dy / Math.max(1, performance.now() - t0);
    y0 = null; mode = null;
    if (!wasDrag) return;
    sh.classList.remove('dragging');
    if (band) { sh.style.transform = ''; ov.style.opacity = ''; if (dy > 40) Motion.ask().then((ok) => { if (ok) closeSheet(); }); return; }
    if (dy > Math.min(140, sh.offsetHeight * 0.25) || (speed > 0.55 && dy > 30)) closeSheet();
    else { sh.style.transform = ''; ov.style.opacity = ''; }
  };
  sh.addEventListener('touchstart', (e) => begin(e.touches[0].clientX, e.touches[0].clientY, e.target), { passive: true });
  sh.addEventListener('touchmove', (e) => follow(e.touches[0].clientX, e.touches[0].clientY, e), { passive: false });
  sh.addEventListener('touchend', release);
  sh.addEventListener('touchcancel', release);
  sh.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || !e.target.closest('.sheet-grab, .sheet-head') || e.target.closest('button')) return;
    begin(e.clientX, e.clientY, e.target);
    const mv = (ev) => follow(ev.clientX, ev.clientY, ev);
    const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); release(); };
    window.addEventListener('pointermove', mv);
    window.addEventListener('pointerup', up);
  });
}
const blurOnEnter = (sh) => sh.querySelectorAll('input').forEach((i) => i.addEventListener('keydown', (e) => { if (e.key === 'Enter' && i.tagName === 'INPUT') i.blur(); }));

// Drag-to-reorder for a list. Items carry [data-sort]; the handle is .drag.
function makeSortable(list, onDrop) {
  if (!list) return;
  list.addEventListener('pointerdown', (e) => {
    const handle = e.target.closest('.drag');
    if (!handle || !list.contains(handle)) return;
    e.preventDefault();
    const items = $$(':scope > [data-sort]', list);
    const item = handle.closest('[data-sort]');
    const from = items.indexOf(item);
    if (from < 0) return;
    const rects = items.map((el) => el.getBoundingClientRect());
    const gap = items.length > 1 ? rects[1].top - rects[0].bottom : 0;
    const startY = e.clientY;
    let to = from;
    item.classList.add('lifting');
    list.classList.add('sorting');
    handle.setPointerCapture(e.pointerId);
    buzz();
    const move = (ev) => {
      const dy = ev.clientY - startY;
      item.style.transform = `translateY(${dy}px) scale(1.02)`;
      const mid = rects[from].top + rects[from].height / 2 + dy;
      to = from;
      for (let i = 0; i < items.length; i++) {
        const c = rects[i].top + rects[i].height / 2;
        if (i < from && mid < c) { to = i; break; }
        if (i > from && mid > c) to = i;
      }
      const shift = rects[from].height + gap;
      items.forEach((el, i) => {
        if (i === from) return;
        const s = from < to && i > from && i <= to ? -shift : from > to && i < from && i >= to ? shift : 0;
        el.style.transform = s ? `translateY(${s}px)` : '';
      });
    };
    const up = () => {
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', up);
      handle.removeEventListener('pointercancel', up);
      list.classList.remove('sorting');
      item.classList.remove('lifting');
      items.forEach((el) => { el.style.transform = ''; });
      if (to !== from) { buzz(); onDrop(from, to); }
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', up);
    handle.addEventListener('pointercancel', up);
  });
}

// ================= Dialogs & toast =================
// Resolves true (ok), false (cancel) or 'alt' (the second choice, when `alt` is given: e.g. "Delete this one" / "Stop monthly").
function ask({ title, msg, ok = 'OK', destructive = false, cancel = 'Cancel', alt = null }) {
  return new Promise((resolve) => {
    const wrap = document.createElement('div');
    wrap.className = 'dlg-wrap';
    wrap.innerHTML = `<div class="overlay"></div><div class="dlg" role="alertdialog"><div class="dlg-box">${title || msg ? `<div class="dlg-msg">${title ? `<b>${esc(title)}</b>` : ''}${esc(msg || '')}</div>` : ''}<button data-r="1" class="${destructive ? 'destructive' : ''}">${esc(ok)}</button>${alt ? `<button data-r="2" class="${destructive ? 'destructive' : ''}">${esc(alt)}</button>` : ''}</div><div class="dlg-box dlg-cancel"><button data-r="0">${esc(cancel)}</button></div></div>`;
    $('#dialog-root').appendChild(wrap);
    const ov = $('.overlay', wrap), d = $('.dlg', wrap);
    requestAnimationFrame(() => requestAnimationFrame(() => { ov.classList.add('show'); d.classList.add('show'); }));
    let lay = null; const done = (v) => { if (window.Layers) Layers.drop(lay); ov.classList.remove('show'); d.classList.remove('show'); setTimeout(() => wrap.remove(), 350); resolve(v); };
    if (window.Layers) lay = Layers.add(() => done(false), { el: wrap }); // 28 Dec: Back = Cancel
    wrap.addEventListener('click', (e) => {
      e.stopPropagation();
      const b = e.target.closest('button');
      if (b) done(b.dataset.r === '1' ? true : b.dataset.r === '2' ? 'alt' : false);
      else if (e.target === ov) done(false);
    });
  });
}
// A toast with a button (Undo, Fix) stays 8 seconds (SYSTEM §5). A plain message that comes meanwhile waits until it is
// gone, so it never takes the Undo button away (audit B9); only the newest waiting message is kept.
let toastT, btnUntil = 0, toastWait = null;
function toast(msg, action) {
  const t = $('#toast');
  if (!action && Date.now() < btnUntil) { toastWait = msg; return; }
  t.innerHTML = `<span>${esc(msg)}</span>${action ? `<button class="toast-btn">${esc(action.label)}</button>` : ''}`;
  if (action) $('.toast-btn', t).addEventListener('click', () => { t.classList.remove('show'); btnUntil = 0; toastWait = null; clearTimeout(toastT); action.run(); });
  t.classList.remove('show');
  void t.offsetWidth;
  t.classList.add('show');
  clearTimeout(toastT);
  btnUntil = action ? Date.now() + 8000 : 0;
  toastT = setTimeout(() => {
    t.classList.remove('show'); btnUntil = 0;
    if (toastWait) { const m = toastWait; toastWait = null; toastT = setTimeout(() => toast(m), 300); }
  }, action ? 8000 : 2200);
}
// restore() must put back ONLY what that one change did (never a whole copy of the list: that would undo later changes too)
const undoToast = (msg, restore) => toast(msg, { label: 'Undo', run: () => { restore(); save(); render(); toast('Restored'); } });

// ================= Passcode lock =================
async function hashPin(pin, salt) {
  const txt = salt + ':' + pin;
  if (window.crypto && crypto.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(txt));
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  let h = 5381;
  for (const ch of txt) h = ((h * 33) ^ ch.charCodeAt(0)) >>> 0;
  return 'd' + h.toString(16);
}
function pinPad({ title, sub, onDone, onCancel, onForgot }) {
  const root = $('#lock-root');
  let code = '', busy = false;
  root.innerHTML = `<div class="lock" role="dialog" aria-modal="true">
    <div class="lock-ic"><img src="icons/icon-192.png" alt=""></div>
    <div class="lock-title" id="pt">${title}</div>
    <div class="lock-sub" id="ps">${sub || ''}</div>
    <div class="dots" id="pd"><i></i><i></i><i></i><i></i></div>
    <div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button data-k="${n}">${n}</button>`).join('')}
      <button class="ghost" data-k="cancel">${onCancel ? 'Cancel' : ''}</button><button data-k="0">0</button><button class="ghost" data-k="del" aria-label="Delete">${I.del}</button></div>
    ${onForgot ? '<button class="link lock-foot" data-k="forgot">Forgot passcode?</button>' : ''}
  </div>`;
  const dots = $('#pd', root);
  const paint = () => [...dots.children].forEach((d, i) => d.classList.toggle('on', i < code.length));
  const ctrl = {
    reset(msg, shake) {
      code = ''; busy = false; paint();
      if (msg != null) $('#ps', root).textContent = msg;
      if (shake) { dots.classList.remove('shake'); void dots.offsetWidth; dots.classList.add('shake'); try { navigator.vibrate && navigator.vibrate([30, 40, 30]); } catch (e) { /* ignore */ } }
    },
    setTitle(t, s) { $('#pt', root).textContent = t; $('#ps', root).textContent = s || ''; },
    close() {
      const l = $('.lock', root);
      document.removeEventListener('keydown', onKey);
      if (!l) return;
      l.classList.add('out');
      setTimeout(() => { root.innerHTML = ''; }, 260);
    },
  };
  const press = (k) => {
    if (busy) return;
    if (k === 'del') { code = code.slice(0, -1); paint(); return; }
    if (k === 'cancel') { if (onCancel) { ctrl.close(); onCancel(); } return; }
    if (k === 'forgot') { onForgot && onForgot(ctrl); return; }
    if (code.length >= 4) return;
    code += k; paint();
    if (code.length === 4) { busy = true; setTimeout(() => onDone(code, ctrl), 140); }
  };
  root.querySelector('.lock').addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (b) press(b.dataset.k); });
  const onKey = (e) => { if (/^\d$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('del'); };
  document.addEventListener('keydown', onKey);
  if (window.Layers) Layers.add(() => press('cancel'), { hold: !onCancel, el: root.querySelector('.lock') }); // 28 Dec: Back = Cancel; the lock itself never closes
  return ctrl;
}
let locked = false;
const onUnlock = []; // things to do right after the passcode is entered
function lockNow() {
  if (!S.settings.pin || locked) return;
  locked = true;
  const bb = document.getElementById('br-banner'); if (bb) bb.remove(); // the Teacher payment banner never shows over the passcode (bridge.js banner)
  pinPad({
    title: 'Enter passcode',
    onDone: async (code, c) => {
      if ((await hashPin(code, S.settings.pin.salt)) === S.settings.pin.hash) {
        locked = false; c.close();
        onUnlock.splice(0).forEach((f) => f());
      } else c.reset('Wrong passcode', true);
    },
    onForgot: async (c) => {
      const ok = await ask({ title: 'Forgot your passcode?', msg: 'The only way back in is to erase everything on this phone and start again. If you saved a backup file, you can restore it afterwards.', ok: 'Erase everything', destructive: true });
      if (!ok) return;
      // The automatic copies go too — otherwise they'd open the data without the passcode.
      dropAllCopies();
      dropAllPics();
      S = blank(); if (typeof BR !== 'undefined') BR.replaced(); save(); applyTheme(); UI.cur = 'UZS';
      locked = false; c.close(); render();
      toast('All data erased');
    },
  });
}
function setPinFlow(onFinish) {
  let first = null;
  pinPad({
    title: 'Create a passcode', sub: 'Enter 4 digits',
    onCancel: () => onFinish(false),
    onDone: async (code, c) => {
      if (!first) { first = code; c.setTitle('Repeat passcode', 'Enter the same 4 digits again'); c.reset(); }
      else if (code === first) {
        const salt = uid();
        S.settings.pin = { salt, hash: await hashPin(code, salt) };
        save(); c.close(); onFinish(true);
      } else { first = null; c.setTitle('Create a passcode', "The codes didn't match — try again"); c.reset(null, true); }
    },
  });
}

// ================= Pages, render & navigation =================
const PAGES = {};   // tab -> { title, render(): html, after(animate), resize() }
const ACTIONS = {}; // data-act -> (el, value, id, event)
const TAB_ORDER = ['home', 'history', 'stats', 'goals', 'schedule'];

// A page that fails to draw shows this instead of a blank screen (the data is never touched).
const pageError = (err) => `<header class="lt"><h1>${esc(PAGES[UI.tab].title)}</h1></header><section class="card empty"><div class="big">${ic('bolt', '#FF9500', 'xl')}</div><h3>This page couldn't be shown</h3><p>Your data is safe. Try another tab, or close the app and open it again.</p><p class="hint">${esc((err && err.message) || err)}</p></section>`;
// animate: the page's blocks rise in one after another (first start).
// dir (1 / -1): the page slides in from the right / left — another tab. With `keep`, only the
// blocks after the first `keep` ones slide (a new choice in a segmented control: the title and
// the control stay where they are).
// A change on the page you're looking at (not a new tab or a new choice sliding in): rows glide
// to their new places and a new row fades in, instead of everything jumping.
function render(animate, dir = 0, keep = 0, fromTab = false) {
  if (!animate && !fromTab && !reduceMotion()) { animateChange($('#view'), () => draw(animate, dir, keep, fromTab)); return; }
  draw(animate, dir, keep, fromTab);
}
const ROW_BOX = '.row, .card';
function animateChange(root, change) {
  const vh = window.innerHeight, before = new Map();
  for (const n of root.querySelectorAll('[data-id]')) {
    const k = n.dataset.act + ':' + n.dataset.id;
    if (before.has(k)) continue;
    const r = (n.closest(ROW_BOX) || n).getBoundingClientRect();
    if (r.height && r.bottom > -80 && r.top < vh + 80) before.set(k, r);
  }
  change();
  if (!before.size) return;
  const seen = new Set(), done = new Set(), fresh = [];
  for (const n of root.querySelectorAll('[data-id]')) {
    const k = n.dataset.act + ':' + n.dataset.id, box = n.closest(ROW_BOX) || n;
    if (seen.has(k) || done.has(box)) continue;
    seen.add(k);
    done.add(box);
    const r0 = before.get(k);
    if (!r0) { fresh.push(box); continue; }
    if (done.size > 80) continue;
    const r = box.getBoundingClientRect(), dx = r0.left - r.left, dy = r0.top - r.top;
    if ((Math.abs(dx) < 1 && Math.abs(dy) < 1) || Math.abs(dy) > vh) continue;
    box.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 340, easing: 'cubic-bezier(.2, .9, .3, 1)' });
  }
  if (fresh.length <= 4) fresh.forEach((b) => { const r = b.getBoundingClientRect(); if (r.bottom > 0 && r.top < vh) b.classList.add('appear'); });
}
function draw(animate, dir, keep, fromTab) {
  const v = $('#view');
  const page = PAGES[UI.tab];
  if (!fromTab && !clockDraw) { dropKept(); keepEpoch++; soonPrewarm(); } // something changed: pages kept from before are out of date (clockDraw: only the clock moved, nothing changed)
  memo = {}; // totals are worked out once for this draw (see sums())
  let html;
  try { html = page.render(); } catch (err) { console.error(err); html = pageError(err); }
  v.innerHTML = html;
  v.classList.remove('enter', 'slide', 'settled');
  if (animate && !reduceMotion()) {
    if (dir) v.style.setProperty('--dir', dir);
    if (dir && keep) [...v.children].forEach((c, i) => { if (i >= keep) { c.classList.add('sub-in'); c.style.setProperty('--i', Math.min(i - keep, 5)); } });
    else {
      if (!dir) [...v.children].forEach((c, i) => c.style.setProperty('--i', Math.min(i, 9)));
      void v.offsetWidth;
      if (dir && fromTab) tabVeil(); else v.classList.add(dir ? 'slide' : 'enter');
    }
  }
  pageChrome();
  if (page.after) { try { page.after(animate); } catch (err) { console.error(err); } }
  memo = null;
  v._built = { tab: UI.tab, rev: S.rev, day: todayIso(), t: Date.now(), epoch: keepEpoch };
  if (UI.flashId) setTimeout(() => { UI.flashId = null; }, 50);
}
// The tab bar and the title for the page that's showing.
function pageChrome() {
  const page = PAGES[UI.tab];
  const idx = TAB_ORDER.indexOf(UI.tab);
  $('#tabs').style.setProperty('--i', idx);
  $$('#tabs [data-tab]').forEach((b) => {
    const on = b.dataset.tab === UI.tab;
    b.classList.toggle('on', on);
    if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  $('#topbar-title').textContent = page.title;
}

// ================= Pages kept for later =================
// A tab you leave is not thrown away: its page is kept (off the screen) and comes back at once,
// where you left it, when you return — unless something changed since, or it's over a minute
// old (times, "today"), and then it's drawn fresh. Tabs you haven't opened yet are built in a
// quiet moment after the app starts, so even the first visit opens at once.
let kept = {}; // tab → { nodes: DocumentFragment, y, rev, day, t, epoch }
let keepEpoch = 0; // goes up whenever anything changes; a page built before that is out of date
const KEEP_MS = { schedule: 60000 }; // the schedule shows the time now; other pages only the day
// (Not tied to every save: background saves, like the daily safety copy, change nothing on a page.
// Every change you can see redraws the page you're on, and that makes keepEpoch go up.)
const keptFresh = (k, tab) => !!k && k.epoch === keepEpoch && k.day === todayIso() && Date.now() - k.t < (KEEP_MS[tab] || 600000);
// Pages stay where they are: a tab you leave is not taken apart, only set aside (a hidden, fixed
// layer), so coming back is a class change and a slide, with no page being moved or laid out again.
const stashIds = (el) => el.querySelectorAll('[id]').forEach((x) => { x.dataset.kid = x.id; x.removeAttribute('id'); });
const unstashIds = (el) => el.querySelectorAll('[data-kid]').forEach((x) => { x.id = x.dataset.kid; x.removeAttribute('data-kid'); });
// A tab change: the new page is simply there, and a screen-sized cover the colour of the background fades away
// over it. Only that one light layer is animated, never the whole (tall) page.
// The small title at the top shows only when the page is scrolled; set it at once for the page that arrives.
// 13 Dec 2026 (audit B2): the scroll position is read one picture later, not in the middle of the tab change (up to 142 ms there)
function syncTopbar() { cancelAnimationFrame(syncTopbar.f); syncTopbar.f = requestAnimationFrame(() => $('#topbar').classList.toggle('show', window.scrollY > 44)); }
function tabVeil() {
  $$('.tab-veil').forEach((x) => x.remove());
  const el = document.createElement('div');
  el.className = 'tab-veil';
  document.body.appendChild(el);
  el.addEventListener('animationend', () => el.remove());
  setTimeout(() => el.remove(), 500);
}
function dropKept() { Object.values(kept).forEach((k) => k && k.el && k.el.remove()); kept = {}; }
function park(el) {
  el.classList.remove('ghost', 'building');
  el.classList.add('parked');
  el.style.top = '';
  el.style.removeProperty('--dir');
  el.inert = true;
  el.setAttribute('aria-hidden', 'true');
}
// A page that has slid away: set aside for coming back, or thrown out when it is already out of date.
function retire(el, tab, y, built) {
  if (!built || built.tab !== tab || !keptFresh(built, tab) || kept[tab]) { el.remove(); return; }
  park(el);
  kept[tab] = { el, y, rev: built.rev, day: built.day, t: built.t, epoch: built.epoch, shown: true };
}
// Show a kept page again. Returns false when there's none (or it's out of date).
function restorePage(tab, dir) {
  const k = kept[tab];
  delete kept[tab];
  if (!keptFresh(k, tab)) { if (k) k.el.remove(); return false; }
  const old = $('#view'), el = k.el;
  if (old && old !== el) { old.removeAttribute('id'); }
  unstashIds(el);
  el.id = 'view';
  el.classList.remove('parked', 'enter', 'slide');
  el.inert = false;
  el.removeAttribute('aria-hidden');
  el.classList.toggle('settled', !!k.shown); // a page that was on the screen before comes back as it was: its charts don't grow again
  window.scrollTo(0, k.y);
  syncTopbar();
  if (dir && !reduceMotion()) tabVeil();
  pageChrome();
  return true;
}
// Build the tabs not opened yet, one per quiet moment, off the screen and set aside, so even the
// first visit opens at once. The page you're on is not touched.
function prewarmPages() {
  const idle = window.requestIdleCallback || ((f) => setTimeout(f, 200));
  const next = TAB_ORDER.find((t) => t !== UI.tab && !keptFresh(kept[t], t));
  if (!next) return;
  idle(() => {
    if (sheet || locked || document.hidden || keptFresh(kept[next], next) || next === UI.tab || Date.now() - Math.max(lastTouch, lastTouchAt) < 1500) { setTimeout(prewarmPages, 1500); return; }
    const v = $('#view'), tab = UI.tab, nv = document.createElement('main');
    nv.className = 'view building';
    v.after(nv);
    stashIds(v); // the same ids can't be on two pages while the new one is drawn
    v.removeAttribute('id');
    nv.id = 'view';
    let ok = false;
    UI.tab = next;
    try {
      memo = {};
      let html;
      try { html = PAGES[next].render(); } catch (err) { html = null; }
      if (html != null) {
        nv.innerHTML = html;
        if (PAGES[next].after) { try { PAGES[next].after(false); } catch (err) { console.error(err); } }
        void nv.offsetHeight; // lay it out now, while nothing else is happening
        ok = true;
      }
    } finally {
      memo = null;
      UI.tab = tab;
      nv.removeAttribute('id');
      stashIds(nv);
      v.id = 'view';
      unstashIds(v);
    }
    if (ok) {
      park(nv);
      kept[next] = { el: nv, y: 0, rev: S.rev, day: todayIso(), t: Date.now(), epoch: keepEpoch, shown: false };
    } else nv.remove();
    setTimeout(prewarmPages, 300);
  }); // 13 Dec (audit B1/B2): only in a really quiet moment (it was forced after 3 s, even in the middle of a tap)
}
let lastTouch = 0, prewarmT = 0;
// After a change, build the other pages again a little later (when you've stopped tapping).
// 11 Nov 2026: the other tabs are built in the background only when the phone has been left alone for a moment, never right under a finger
let clockDraw = false, lastTouchAt = 0;
['pointerdown', 'pointerup', 'scroll'].forEach((t) => window.addEventListener(t, () => { lastTouchAt = Date.now(); }, { capture: true, passive: true }));
function soonPrewarm() { clearTimeout(prewarmT); prewarmT = setTimeout(function go() { if (Date.now() - lastTouchAt < 2500) { prewarmT = setTimeout(go, 1500); return; } prewarmPages(); }, 3000); }
['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach((t) => window.addEventListener(t, () => { lastTouch = Date.now(); }, { passive: true, capture: true }));
window.addEventListener('resize', () => { dropKept(); }); // kept charts were drawn for the old width
// Re-render after a choice in a segmented control (or the ‹ › arrows next to it): what's above
// stays put, what's below slides in from the side of the new choice.
function renderSub(el, dir) {
  const v = $('#view');
  const k = [...v.children].findIndex((c) => c.contains(el));
  if (!dir || k < 0) { render(); return; }
  render(true, dir, k + 1);
}
// +1 when the tapped choice is to the right of the current one, -1 when to the left.
function segDir(a) {
  const bs = $$(':scope > button', a.parentElement);
  return Math.sign(bs.indexOf(a) - bs.findIndex((b) => b.classList.contains('on')));
}

// ================= Swiping between pages =================
// Part of a page (a day, a month) that follows the finger sideways: the next or previous page comes
// in from the side. Let go past about a third of the way, or flick, and it stays; otherwise it
// springs back. At the ends it only gives a little. dir: 1 = next (finger moves left), -1 = previous.
// o: { has(dir), page(dir) → html, mount(pane, dir), move(p), go(dir), rest(), skip(target) }
const PAGE_GAP = 32; // space between two pages while they move
let quietDraw = false; // charts appear at once (no grow animation) after a swipe, as the page already showed them
function bindPager(el, o) {
  if (!el) return;
  let st = null, movedAt = 0;
  const side = (dir) => {
    if (!o.has(dir)) return null;
    const p = document.createElement('div');
    p.className = 'pg-side';
    p.inert = true;
    p.setAttribute('aria-hidden', 'true');
    p.style.transform = `translateX(${dir * st.W}px)`;
    p.innerHTML = o.page(dir);
    p.querySelectorAll('[id]').forEach((x) => x.removeAttribute('id'));
    el.appendChild(p);
    if (o.mount) o.mount(p, dir);
    return p;
  };
  const follow = (dx) => {
    const end = (dx > 0 && !st.prev) || (dx < 0 && !st.next);
    st.x = end ? dx / 3 : clamp(dx, -st.W, st.W);
    el.style.transform = `translate3d(${st.x.toFixed(1)}px,0,0)`;
    if (o.move) o.move(-st.x / st.W);
  };
  el.addEventListener('pointerdown', (e) => {
    if ((st && (st.on || st.done)) || e.button > 0 || (o.skip && o.skip(e.target))) return; // one finger at a time
    st = { id: e.pointerId, x0: e.clientX, y0: e.clientY, on: false, x: 0, pts: [] };
  });
  el.addEventListener('pointermove', (e) => {
    if (!st || e.pointerId !== st.id || st.done) return;
    const dx = e.clientX - st.x0, dy = e.clientY - st.y0;
    if (!st.on) {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      if (Math.abs(dx) < Math.abs(dy) * 1.2) { st = null; return; } // scrolling up or down
      st.on = true;
      el.classList.remove('from-r', 'from-l');
      try { el.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      st.W = el.offsetWidth + PAGE_GAP;
      st.prev = side(-1);
      st.next = side(1);
      el.classList.add('paging');
    }
    st.pts.push([e.timeStamp, e.clientX]);
    if (st.pts.length > 8) st.pts.shift();
    follow(dx);
  });
  const release = (e) => {
    if (!st || e.pointerId !== st.id || st.done) return;
    const s = st;
    if (!s.on) { st = null; return; }
    s.done = true; // a new swipe waits until this one has settled
    movedAt = Date.now();
    // How fast the finger was moving at the end (px per ms): a flick turns the page too.
    const last = s.pts[s.pts.length - 1], recent = s.pts.filter((p) => last[0] - p[0] <= 100);
    const v = recent.length > 1 ? (last[1] - recent[0][1]) / Math.max(1, last[0] - recent[0][0]) : 0;
    let dir = 0;
    if (e.type === 'pointerup') {
      if (s.next && s.x < -16 && (s.x < -s.W * 0.3 || v < -0.25)) dir = 1;
      else if (s.prev && s.x > 16 && (s.x > s.W * 0.3 || v > 0.25)) dir = -1;
    }
    const to = -dir * s.W;
    const ms = reduceMotion() ? 0 : Math.round(clamp(Math.abs(to - s.x) / Math.max(Math.abs(v), 1.2), 150, 330));
    const ease = `transform ${ms}ms cubic-bezier(.2, .75, .25, 1)`;
    el.classList.add('settling');
    el.style.transition = ease;
    el.style.transform = `translate3d(${to}px,0,0)`;
    if (o.move) o.move(dir, ease);
    setTimeout(() => {
      st = null;
      if (!el.isConnected) return; // the page was drawn again meanwhile
      if (dir) {
        const y = window.scrollY;
        buzz();
        quietDraw = true;
        try { o.go(dir); } finally { quietDraw = false; }
        settleScroll(y);
        return;
      }
      [s.prev, s.next].forEach((p) => p && p.remove());
      el.classList.remove('paging', 'settling');
      el.style.transition = '';
      el.style.transform = '';
      if (o.rest) o.rest();
    }, ms + 30);
  };
  el.addEventListener('pointerup', release);
  el.addEventListener('pointercancel', release);
  // the end of a swipe must not also count as a tap
  el.addEventListener('click', (e) => { if (Date.now() - movedAt < 400) { e.stopPropagation(); e.preventDefault(); } }, true);
}
// A shorter page can't stay scrolled as far down as the one before: the window glides up to it
// instead of jumping (the extra room below goes at the next redraw).
function settleScroll(y) {
  const max = document.documentElement.scrollHeight - window.innerHeight, pg = $('#view .pager');
  if (!pg || y <= max + 1) return;
  pg.style.minHeight = `${pg.offsetHeight + Math.ceil(y - max)}px`;
  window.scrollTo(0, y);
  window.scrollTo({ top: max, behavior: reduceMotion() ? 'auto' : 'smooth' });
}
// After ‹ › or a tap on another page: the pager's content slides in from that side.
function pagerIn(dir) {
  const p = $('#view .pager');
  if (!p || !dir || reduceMotion()) return;
  p.classList.add(dir > 0 ? 'from-r' : 'from-l');
}

let pushedTab = false;
function goTab(tab) {
  if (tab === UI.tab) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
  if (UI.tab === 'home') { history.pushState({ tab }, ''); pushedTab = true; }
  else if (tab === 'home' && pushedTab) { history.back(); return; }
  else history.replaceState({ tab }, '');
  showTab(tab);
}
// The old page slides out one way while the new one slides in from the other (by tab order).
function showTab(tab) {
  const dir = Math.sign(TAB_ORDER.indexOf(tab) - TAB_ORDER.indexOf(UI.tab)) || 1;
  const from = UI.tab, y = window.scrollY;
  UI.tab = tab;
  const v = $('#view'), built = v._built;
  $$('.view.ghost').forEach((g) => { if (g._done) g._done(); else g.remove(); });
  // The page you leave is set aside at once (no big layer is animated: that is what a phone struggles with).
  // The spot for a new page is taken BEFORE the old one is set aside: when the old page is thrown out
  // instead, there would be nothing left to put the new one next to (and the screen stayed blank).
  const nv = document.createElement('main');
  nv.className = 'view';
  v.after(nv);
  v.removeAttribute('id');
  stashIds(v);
  v.classList.remove('enter', 'slide');
  retire(v, from, y, built);
  if (restorePage(tab, dir)) { nv.remove(); return; }
  nv.id = 'view';
  window.scrollTo(0, 0);
  syncTopbar();
  render(true, dir, 0, true);
}
window.addEventListener('popstate', (e) => {
  const st = e.state || {};
  if (sheetSkip) { sheetSkip--; return; } // our own jump back to an earlier step: the page is already on screen
  if (sheet && st.sheet === sheet.hid && !st.pic) { // one step back inside the open sheet
    const step = st.step || 0;
    if (step < sheetSteps.length - 1) { sheetSteps.length = step + 1; const p = sheetSteps[step]; sheet.sh.innerHTML = p.html; sheet.sh.classList.remove('swap'); void sheet.sh.offsetWidth; sheet.sh.classList.add('swap'); p.mount && p.mount(sheet.sh); }
    return;
  }
  if (sheet && st.sheet !== sheet.hid) {
    if (!sheet.going && sheetDirty()) { // the phone's Back on a form with typed data: stay, and ask
      history.pushState({ tab: UI.tab, sheet: sheet.hid, step: sheetSteps.length - 1 }, '');
      Motion.ask().then((ok) => { if (ok) closeSheet(); });
      return;
    }
    closeSheetNow();
  }
  const tab = st.tab || 'home';
  if (tab === 'home') pushedTab = false;
  if (tab !== UI.tab) showTab(tab);
});

// ================= Press and slide =================
const tick = () => { try { navigator.vibrate && navigator.vibrate(8); } catch (e) { /* no haptics */ } };
// Tab bar: tap a tab, or press anywhere on the bar and slide — the highlight follows the finger
// and the page under it opens when you let go (like the iPhone's tab bar).
function bindTabSlide(tabs, go) {
  const ind = $('.tab-ind', tabs);
  const btns = () => $$('[data-tab]', tabs);
  let st = null, slidAt = 0;
  tabs.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return;
    st = { id: e.pointerId, x0: e.clientX, on: false, over: -1 };
  });
  tabs.addEventListener('pointermove', (e) => {
    if (!st || e.pointerId !== st.id) return;
    if (!st.on) {
      if (Math.abs(e.clientX - st.x0) < 8) return;
      st.on = true;
      try { tabs.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      tabs.classList.add('sliding');
    }
    const bs = btns(), r = tabs.getBoundingClientRect(), w = (r.width - 10) / bs.length;
    const x = clamp(e.clientX - r.left - 5 - w / 2, 0, w * (bs.length - 1));
    ind.style.transform = `translateX(${x.toFixed(1)}px)`;
    const over = clamp(Math.round(x / w), 0, bs.length - 1);
    if (over !== st.over) {
      if (st.over >= 0) tick();
      st.over = over;
      bs.forEach((b, i) => b.classList.toggle('over', i === over));
    }
  });
  const end = (e) => {
    if (!st || e.pointerId !== st.id) return;
    const s = st;
    st = null;
    if (!s.on) return;
    slidAt = Date.now();
    const b = btns()[s.over];
    tabs.classList.remove('sliding');
    ind.style.transform = '';
    btns().forEach((x) => x.classList.remove('over'));
    if (e.type === 'pointerup' && b && !b.classList.contains('on')) go(b.dataset.tab);
  };
  tabs.addEventListener('pointerup', end);
  tabs.addEventListener('pointercancel', end);
  // the end of a slide must not also count as a tap
  tabs.addEventListener('click', (e) => { if (e.isTrusted && Date.now() - slidAt < 350) { e.stopPropagation(); e.preventDefault(); } }, true);
}
// Segmented controls work the same way: slide the highlight along and let go on a choice.
function bindSegSlide() {
  let st = null, slidAt = 0;
  document.addEventListener('pointerdown', (e) => {
    const seg = e.button > 0 ? null : e.target.closest('.seg');
    const thumb = seg && $(':scope > .seg-thumb', seg);
    st = thumb ? { seg, thumb, id: e.pointerId, x0: e.clientX, y0: e.clientY, on: false, over: -1, x: 0, w: 1 } : null;
  });
  document.addEventListener('pointermove', (e) => {
    if (!st || e.pointerId !== st.id) return;
    if (!st.on) {
      const dx = Math.abs(e.clientX - st.x0), dy = Math.abs(e.clientY - st.y0);
      if (dy > 10 && dy > dx) { st = null; return; }
      if (dx < 8) return;
      st.on = true;
      try { st.seg.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      st.seg.classList.add('sliding');
    }
    const bs = $$(':scope > button', st.seg), r = st.seg.getBoundingClientRect();
    st.w = (r.width - 4) / bs.length;
    st.x = clamp(e.clientX - r.left - 2 - st.w / 2, 0, st.w * (bs.length - 1));
    st.thumb.style.animation = 'none';
    st.thumb.style.transform = `translateX(${st.x.toFixed(1)}px)`;
    const over = clamp(Math.round(st.x / st.w), 0, bs.length - 1);
    if (over !== st.over) {
      if (st.over >= 0) tick();
      st.over = over;
      bs.forEach((b, i) => b.classList.toggle('over', i === over));
    }
  });
  const end = (e) => {
    if (!st || e.pointerId !== st.id) return;
    const s = st;
    st = null;
    if (!s.on) return;
    slidAt = Date.now();
    s.seg.classList.remove('sliding');
    const bs = $$(':scope > button', s.seg), b = bs[s.over];
    bs.forEach((x) => x.classList.remove('over'));
    if (e.type !== 'pointerup' || !b || b.classList.contains('on') || !ACTIONS[b.dataset.act]) { s.thumb.style.transform = ''; return; }
    segMem[b.dataset.act] = s.x / s.w; // the new highlight glides on from where the finger left it
    ACTIONS[b.dataset.act](b, b.dataset.v, b.dataset.id, e);
  };
  document.addEventListener('pointerup', end);
  document.addEventListener('pointercancel', end);
  document.addEventListener('click', (e) => { if (e.isTrusted && Date.now() - slidAt < 350 && e.target.closest('.seg')) { e.stopPropagation(); e.preventDefault(); } }, true);
}

document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-act]');
  if (!a || a.disabled) return;
  const fn = ACTIONS[a.dataset.act];
  if (fn) fn(a, a.dataset.v, a.dataset.id, e);
});
// Marks the chosen button inside a picker without re-rendering it.
const pick = (a, sel) => a.closest(sel).querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === a));

Object.assign(ACTIONS, {
  tab: (a) => goTab(a.dataset.tab),
  'close-sheet': () => closeSheet(),
  cur: (a, v) => { if (UI.cur === v) return; UI.cur = v; S.settings.currency = v; save(); render(); },
  fab: () => {
    if (UI.tab === 'goals') openGoalForm();
    else openTx();
  },
});
