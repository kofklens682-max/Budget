'use strict';
/* The Schedule page (25 Dec 2026, his picks after ten looks): day = colored blocks and free time, week = time grid, one short form,
   own parts inside a block, "Only once", move and stretch with a finger, 20 colors with 4 shades each.
   Data: S.schedule.items (see core.js). Lessons (activities "T<group id>") are the same record as in Teacher: bridge.js sends every change. */

/* ---------- colors: 20, each one softer / actual / brighter / darker ---------- */
const SCH_COLORS = (() => {
  const L = [['Blue', '#6CB8FF'], ['Sky', '#8AD8FF'], ['Ocean', '#4FA3E3'], ['Indigo', '#8FA3FF'], ['Turquoise', '#5FD3D6'], ['Mint', '#8BE3BC'], ['Green', '#6FD98A'], ['Lime', '#BCE052'], ['Olive', '#C2C468'], ['Yellow', '#FFD84D'],
    ['Gold', '#EFBE45'], ['Orange', '#FFB454'], ['Peach', '#FFCBA6'], ['Coral', '#FF9E7A'], ['Red', '#FF8078'], ['Pink', '#FF9EC4'], ['Purple', '#C6A0FF'], ['Sand', '#DCC9A6'], ['Brown', '#C79F7C'], ['Gray', '#C3C8D2']];
  const hsl = (h) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, l = (mx + mn) / 2; let H = 0; if (d) H = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return [H * 60, d ? d / (1 - Math.abs(2 * l - 1)) : 0, l]; };
  const hex = (h, s, l) => { const a = s * Math.min(l, 1 - l), f = (n) => { const k = (n + h / 30) % 12; return Math.round((l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255).toString(16).padStart(2, '0'); }; return ('#' + f(0) + f(8) + f(4)).toUpperCase(); };
  return L.map(([n, c]) => { const [h, s, l] = hsl(c), gray = s < 0.16; return { n, s: [hex(h, s * 0.9, l + (1 - l) * 0.5), c, gray ? hex(h, s, l - 0.09) : hex(h, Math.min(1, s * 1.15 + 0.05), Math.max(0.46, l - 0.13)), hex(h, gray ? s : s * 0.78, l * 0.66)] }; });
})();
const SHADES = ['Softer', 'Actual', 'Brighter', 'Darker'];
const schAt = (c) => { const u = String(c || '').toUpperCase(); for (let i = 0; i < SCH_COLORS.length; i++) { const j = SCH_COLORS[i].s.indexOf(u); if (j >= 0) return [i, j]; } return [0, 1]; };
// black or white words, whichever is easier to read on this color
const schInk = (c) => { const v = [1, 3, 5].map((i) => { const x = parseInt(c.slice(i, i + 2), 16) / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }), l = v[0] * 0.2126 + v[1] * 0.7152 + v[2] * 0.0722; return (l + 0.05) / 0.061 >= 1.05 / (l + 0.05) ? '#1c1c1e' : '#fff'; };
const schVar = (c) => `--c: ${c};--t: ${schInk(c)}`;
// An activity with no color yet gets the first one nobody has (your university blue, then yellow, green, orange...).
function schC(id) {
  const acts = S.schedule.acts.filter((a) => a.id !== 'free'), a = acts.find((x) => x.id === id); if (!a) return '#C3C8D2';
  if (!a.sc) { const uni = /univ|wiut/i, used = new Set(acts.filter((x) => x.sc).map((x) => schAt(x.sc)[0])), order = [0, 9, 6, 11, 4, 7, 13, 1, 5, 10, 3, 14, 2, 8, 17, 12, 18, 16, 15, 19];
    [...acts].sort((x, y) => uni.test(y.name) - uni.test(x.name)).forEach((x) => { if (x.sc) return; const i = order.find((k) => !used.has(k)); x.sc = SCH_COLORS[i === undefined ? acts.indexOf(x) % 20 : i].s[1]; used.add(i); }); }
  return a.sc;
}

(function () {
  const DAY0 = 480, DAY1 = 1320, uid2 = (d) => uid() + d;
  const mon = (wo) => addDays(new Date(), wo * 7 - todayIdx()), dateOf = (di, wo) => iso(addDays(mon(wo), di));
  const D = { get acts() { return S.schedule.acts.filter((a) => a.id !== 'free').map((a) => ({ id: a.id, n: actView(a.id).name, c: schC(a.id), les: a.kind === 'lesson' })); }, get items() { return S.schedule.items; }, set items(v) { S.schedule.items = v; }, get last() { return S.schedule.last; }, set last(v) { S.schedule.last = v; } };
  const keep = () => save();
  const snap = () => { const c = JSON.stringify({ acts: S.schedule.acts, items: S.schedule.items }), sch = S.schedule; return () => { if (S.schedule === sch) Object.assign(S.schedule, JSON.parse(c)); }; };
  // 25 Dec (user): the schedule is FIXED, no buttons to walk through weeks. TW = a temporary week is open (from the plus button):
  // WO says which week, and every change there is for its dates only. After it the fixed schedule is back by itself.
  let WO = 0, TW = false, F = null, M = null;

  const act = (id) => { const a = S.schedule.acts.find((x) => x.id === id && id !== 'free'); return a ? { id, n: actView(id).name, c: schC(id), les: a.kind === 'lesson' } : { n: 'Block', c: '#C3C8D2' }; };
  const brk = (b, di, wo = WO) => breakFor(b.a, dateOf(di, wo)); // 'Holiday', 'No lesson'... : it stays in the week in grey and is not counted
  const sum = (p) => p.reduce((s, x) => s + x.m, 0), mi = (p) => p.findIndex((x) => x.main), endOf = (b) => b.f + sum(b.p);
  const mFrom = (b) => b.f + sum(b.p.slice(0, mi(b.p))), mLen = (b) => b.p[mi(b.p)].m;
  const du = (m) => { const h = Math.floor(m / 60), r = m % 60; return h ? (r ? `${h}h ${r}m` : `${h}h`) : `${r}m`; };
  const ck = (m) => (m >= 1440 ? `${Math.floor(m / 60) - 24}:${pad2(m % 60)}` : clock(m));
  const range = (a, b) => `${ck(a)}–${ck(b)}`;
  const on = (di, wo = WO) => { const k = dateOf(di, wo); return D.items.filter((b) => (b.date ? b.date === k : b.d === di && !(b.off || []).includes(k))).sort((a, b) => a.f - b.f || a.id.localeCompare(b.id)); };
  const isNow = (di) => WO === 0 && di === todayIdx();
  const dLab = (di, wo = WO) => { const x = addDays(mon(wo), di); return `${x.getDate()} ${MONTHS[x.getMonth()].slice(0, 3)}`; };
  function gaps(di, wo = WO) {
    const out = []; let t = DAY0;
    for (const b of on(di, wo)) { if (b.f > t) out.push([t, Math.min(b.f, DAY1)]); t = Math.max(t, endOf(b)); }
    if (t < DAY1) out.push([t, DAY1]);
    return out.filter((g) => g[1] - g[0] >= 10);
  }
  const hits = (list, f, e, skip) => list.filter((b) => !skip.includes(b.id) && b.f < e && endOf(b) > f);
  const isTr = (p) => /^(travel|commute)/i.test(p.n || '');
  const label = (b, i) => { const p = b.p[i]; if (p.main) return act(b.a).n; if (isTr(p)) return i === 0 ? 'Leave home' : i === b.p.length - 1 && !S.schedule.items.some((x) => x !== b && x.d === b.d && x.f === endOf(b)) ? 'Go home' : 'Travel'; return p.n; };

  /* ---------- day: cards and gaps ---------- */
  // [words in the name, small line icon (week grid), detailed picture (day rows)]
  const ICONS = [[/univer|school|college|course/i, 'gradcap', 'cap'], [/elem|begin|starter/i, 'book', 'book'], [/pre-?int|inter|advanced|upper/i, 'board', 'board'], [/kid|child|junior/i, 'users', 'kids'], [/ielts|study|homework|exam/i, 'pencil', 'paper'], [/gym|sport|train|football|swim|fitness/i, 'dumbbell', 'gym'], [/lunch|dinner|breakfast|food/i, 'utensils', 'plate'], [/librar|read/i, 'book', 'shelf'], [/break|coffee|rest/i, 'coffee', 'cup'], [/doctor|dentist|pharm/i, 'pill', 'medic'], [/shop|market/i, 'cart', 'bag'], [/famil|home/i, 'house', 'house'], [/work|meet/i, 'briefcase', 'work']];
  const icoOf = (n, d) => { const x = ICONS.find(([r]) => r.test(n || '')); return glyph(x ? x[1] : d); };
  // sleek two-tone line icons: thin precise line + a soft fill (class f) in the same color
  const ART = {
    cap: '<path class="f" d="M6.500 11.200v4.500c0 1.500 2.500 2.800 5.500 2.800s5.500-1.300 5.500-2.800v-4.500L12 13.700z"/><path d="M12 5 2.800 9.300 12 13.700l9.200-4.400z"/><path d="M6.500 11.200v4.500c0 1.500 2.500 2.800 5.500 2.800s5.500-1.300 5.500-2.800v-4.500M21.200 9.500v5.300"/>',
    book: '<path class="f" d="M12 6.800c2-1.500 4.800-2 8.500-1.800v12.500c-3.700-.2-6.500.4-8.500 1.900z"/><path d="M12 6.800C10 5.300 7.200 4.800 3.500 5v12.500c3.700-.2 6.500.4 8.500 1.900 2-1.500 4.800-2.100 8.500-1.900V5c-3.700-.2-6.500.3-8.500 1.800zM12 6.800v12.600M6.500 8.900c1 .1 1.900.3 2.700.6M6.500 12.200c1 .1 1.900.3 2.700.6"/>',
    board: '<rect class="f" x="3" y="4.500" width="18" height="11.700" rx="2.200"/><rect x="3" y="4.500" width="18" height="11.700" rx="2.200"/><path d="M12 16.200v2.300M8.500 20.500l3.500-2 3.500 2M7 12.300l2.700-3 2.400 2L17 8"/>',
    kids: '<path class="f" d="M3 19.200c0-3.500 2.600-5.700 6-5.700s6 2.200 6 5.700z"/><circle class="f" cx="9" cy="8" r="3.300"/><circle cx="9" cy="8" r="3.300"/><path d="M3 19.200c0-3.500 2.600-5.700 6-5.700s6 2.200 6 5.700zM15.300 5a3.200 3.200 0 0 1 0 6M17.300 13.900c2.300.7 3.700 2.600 3.700 5.300"/>',
    paper: '<path class="f" d="M13 4H6.500a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2H16a2 2 0 0 0 2-2v-4.500l-6 1.200z"/><path d="M13 4H6.500a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2H16a2 2 0 0 0 2-2v-4M8 8.800h3.200M8 12.200h1.500M8 16h6M11.500 13.200l.6-2.900 6.700-6.700a1.600 1.600 0 0 1 2.300 2.300l-6.700 6.700z"/>',
    gym: '<rect class="f" x="5.500" y="6.300" width="3.400" height="11.400" rx="1.300"/><rect class="f" x="15.100" y="6.300" width="3.400" height="11.400" rx="1.300"/><rect x="5.500" y="6.300" width="3.400" height="11.400" rx="1.300"/><rect x="15.100" y="6.300" width="3.400" height="11.400" rx="1.300"/><path d="M8.900 12h6.200M2.800 9.500v5M21.200 9.500v5"/>',
    bus: '<path class="f" d="M5 7.700h14v5H5z"/><rect x="5" y="3.800" width="14" height="14" rx="3"/><path d="M5 7.700h14M5 12.700h14M12 7.700v5M8.200 15.300h.1M15.700 15.300h.1M7.700 17.800v2.400M16.300 17.800v2.400"/>',
    house: '<path class="f" d="M6 9.700 12 4.500l6 5.200V18a1.800 1.800 0 0 1-1.800 1.800H7.800A1.800 1.800 0 0 1 6 18z"/><path d="M3.700 11.300 12 4.200l8.300 7.100M6 9.700V18a1.800 1.800 0 0 0 1.800 1.800h8.400A1.800 1.800 0 0 0 18 18V9.700M10 19.800v-4.900h4v4.900"/>',
    plate: '<path class="f" d="M17 4c-2.200 1.200-3.200 4-3.200 8.300H17z"/><path d="M6 4v4.700a2.500 2.500 0 0 0 5 0V4M8.500 4v16M17 20V4c-2.200 1.200-3.200 4-3.200 8.300H17"/>',
    shelf: '<rect class="f" x="8.500" y="4.500" width="4.500" height="15" rx="1.200"/><rect x="4" y="7" width="4.500" height="12.500" rx="1.200"/><rect x="8.500" y="4.500" width="4.500" height="15" rx="1.200"/><path d="M14.200 7.600l3.200-.8a1 1 0 0 1 1.200.7l2.500 10.200a1 1 0 0 1-.7 1.200l-2.300.5a1 1 0 0 1-1.200-.7zM10.700 8v.1M6.200 10.500v.1"/>',
    cup: '<path class="f" d="M5 9h11.500v5.500A4.500 4.500 0 0 1 12 19H9.500A4.500 4.500 0 0 1 5 14.500z"/><path d="M5 9h11.500v5.500A4.500 4.500 0 0 1 12 19H9.500A4.500 4.500 0 0 1 5 14.500zM16.500 10.500h1.300a2.400 2.400 0 0 1 0 4.800h-1.400M9 6.200V4.500M12.500 6.200V4.500"/>',
    medic: '<rect class="f" x="3.800" y="7.500" width="16.400" height="12" rx="2.600"/><rect x="3.800" y="7.500" width="16.400" height="12" rx="2.600"/><path d="M9 7.500V6a1.500 1.500 0 0 1 1.500-1.500h3A1.500 1.500 0 0 1 15 6v1.500M12 10.800v5.400M9.300 13.500h5.400"/>',
    bag: '<path class="f" d="M5.500 8.500h13l1 9.700a1.600 1.600 0 0 1-1.600 1.800H6.100a1.600 1.600 0 0 1-1.600-1.800z"/><path d="M5.500 8.500h13l1 9.700a1.600 1.600 0 0 1-1.600 1.800H6.100a1.600 1.600 0 0 1-1.600-1.800zM9 11.500V7a3 3 0 0 1 6 0v4.500"/>',
    work: '<path class="f" d="M3.500 10.200A2.200 2.200 0 0 1 5.700 8h12.600a2.200 2.200 0 0 1 2.200 2.200v2.300c-5 2.500-12 2.500-17 0z"/><rect x="3.500" y="8" width="17" height="11.500" rx="2.200"/><path d="M9 8V6.300a1.500 1.500 0 0 1 1.500-1.500h3A1.500 1.500 0 0 1 15 6.300V8M3.500 12.500c5 2.500 12 2.500 17 0M12 13v2"/>',
    cal: '<path class="f" d="M4 10V8.500a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3V10z"/><rect x="4" y="5.500" width="16" height="14.500" rx="3"/><path d="M4 10h16M8.500 3.700v3.500M15.500 3.700v3.500M8.500 13.500h.1M12 13.500h.1M15.500 13.500h.1M8.500 16.700h.1M12 16.700h.1"/>',
    clock: '<path class="f" d="M12 3.800V12l5.800 5.800A8.200 8.200 0 0 0 12 3.800z"/><circle cx="12" cy="12" r="8.200"/><path d="M12 7.300V12l3.200 2.200"/>',
    plus: '<path d="M12 7.500v9M7.500 12h9"/>',
  };
  const pic = (k, cls = '') => `<i class="s2-ic ${cls}"><svg viewBox="0 0 24 24" aria-hidden="true">${ART[k] || ART.cal}</svg></i>`;
  const picOf = (n, d) => { const x = ICONS.find(([r]) => r.test(n || '')); return pic(x ? x[2] : d); };
  // every row has the same shape: line, picture, name + times, length. One block = one straight line.
  function card(b, di) {
    const a = act(b.a), hol = brk(b, di), now = nowMin(), cur = !hol && isNow(di) && now >= b.f && now < endOf(b), over = !hol && hits(on(di), b.f, endOf(b), [b.id]).length; let t = b.f;
    const rows = b.p.map((p, i) => { const f = t, here = cur && now >= f && now < f + p.m; t += p.m;
      const tag = p.main ? (hol ? `<q>${esc(hol)}</q>` : '') + (over ? '<q class="w">Overlaps</q>' : '') + (b.date && !TW && !hol ? '<q>Only once</q>' : '') : '';
      return `<span class="st${here ? ' here' : ''}">${p.main ? picOf(a.n, a.les ? 'board' : 'cal') : isTr(p) ? pic(i === b.p.length - 1 ? 'house' : 'bus') : picOf(p.n, 'clock')}<span class="tx"><b>${esc(label(b, i))}${tag}</b><small class="num">${range(f, f + p.m)}</small></span><em class="num">${here ? `${du(f + p.m - now)} left` : du(p.m)}</em></span>`; }).join('');
    return `<button class="s2-c${hol ? ' hol' : ''}" style="${schVar(hol ? '#E6E8ED' : a.c)}" data-act="s2-edit" data-id="${b.id}" data-hold="${b.id}">${rows}</button>`;
  }
  const gapRow = (g, di) => { const n = nowMin(), cur = isNow(di) && n >= g[0] && n < g[1]; return `<button class="s2-c free" data-act="s2-gap" data-v="${di}|${g[0]}|${g[1]}|${WO}" aria-label="Free ${range(g[0], g[1])}, add something"><span class="st${cur ? ' here' : ''}">${pic('plus', 'soft')}<span class="tx"><b>Free time</b><small class="num">${range(g[0], g[1])}</small></span><em class="num">${cur ? `${du(g[1] - n)} left` : du(g[1] - g[0])}</em></span></button>`; };
  const holBox = () => { try { const h = window.holRow ? holRow() : ''; return h ? `<div class="hol-wrap">${h}</div>` : ''; } catch (e) { return ''; } };
  window.dayBody = function (di) { // also used by the day pager in schedule.js
    const l = on(di), g = gaps(di), free = g.reduce((s, x) => s + x[1] - x[0], 0);
    const rows = [...l.map((b) => [b.f, 0, card(b, di)]), ...g.map((x) => [x[0], 1, gapRow(x, di)])].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    return `<div class="s2-day"><div class="s2-sum"><b>${WEEK[di]}</b><span class="num">${du(free)} free</span></div><section class="s2-list">${rows.map((r) => r[2]).join('')}</section>${holBox()}</div>`;
  };
  weekStrip = function (di) { // eslint-disable-line no-global-assign
    const from = wsFrom != null ? wsFrom : wsLast != null ? wsLast : di; wsFrom = null; wsLast = di;
    return `<div class="wstrip${from !== di ? ' glide' : ''}" id="wstrip"><i class="ws-ind" style="--i:${di};--from:${from}"></i>${WK.map((n, i) => `<button class="${i === di ? 'sel' : ''} ${isNow(i) ? 'today' : ''}" data-act="sched-day" data-v="${i}" aria-label="${WEEK[i]}"><small>${n}</small><b class="num">${addDays(mon(WO), i).getDate()}</b><span class="wdots">${on(i).filter((b) => !brk(b, i)).slice(0, 4).map((b) => `<i style="--c: ${act(b.a).c}"></i>`).join('')}</span></button>`).join('')}</div>`;
  };
  const weekName = (wo) => (wo === 0 ? 'This week' : wo === 1 ? 'Next week' : wo === -1 ? 'Last week' : `${dLab(0, wo)} – ${dLab(6, wo)}`);
  // what is different from the fixed schedule in one week
  const wkKeys = (wo) => [0, 1, 2, 3, 4, 5, 6].map((d) => dateOf(d, wo));
  const diffs = (wo) => { const k = new Set(wkKeys(wo)), own = D.items.filter((b) => b.date && k.has(b.date)), a = new Set(own.map((b) => b.a)); return own.length + D.items.filter((b) => !b.date && !a.has(b.a) && b.off.some((x) => k.has(x))).length; };
  const nCh = (n) => `${n} change${n > 1 ? 's' : ''}`;
  const nav = () => { const n = diffs(WO), clr = n ? `<button data-act="s2-tclear">Back to fixed</button>` : '';
    if (TW) return `<div class="s2-tw${n ? ' two' : ''}"><span><b>Temporary week</b><small class="num">${dLab(0)} – ${dLab(6)} · ${n ? nCh(n) : 'only this week changes'}</small></span>${clr}<button class="ok" data-act="s2-tdone">Done</button></div>`;
    return n ? `<div class="s2-tw in"><span><b>This week is different</b><small>${nCh(n)}, the fixed schedule is back on Monday</small></span>${clr}</div>` : ''; };
  // the plus button: into the fixed schedule, or only one week
  function addSheet() {
    const w = [0, 1, 2, 3, 4], far = []; for (let i = 5; i < 27; i++) if (diffs(i)) far.push(i);
    openSheet(sheetHead('Add', '<button data-act="close-sheet">Cancel</button>', '') + `<div class="sheet-body s2-form"><div class="form-label">Every week</div><div class="group plain"><button class="s2-add1" data-act="s2-addfix"><span><b>New block</b><small>Goes into your fixed schedule</small></span>${I.chev}</button></div>
      <div class="form-label">Only one week</div><div class="group plain">${[...w, ...far].map((i) => { const n = diffs(i); return `<button class="s2-add1" data-act="s2-tw" data-v="${i}"><span><b>${i < 2 ? weekName(i) : `${dLab(0, i)} – ${dLab(6, i)}`}</b><small class="num">${i < 2 ? `${dLab(0, i)} – ${dLab(6, i)}` : `In ${i} weeks`}${n ? ` · ${nCh(n)}` : ''}</small></span>${I.chev}</button>`; }).join('')}</div><p class="hint">Starts as a copy of your fixed schedule. After that week the fixed one is back by itself.</p></div>`, null);
  }

  /* ---------- week: when am I free? ---------- */
  const SHORT = [[/^univer/i, 'Uni'], [/^elem/i, 'Elem'], [/^pre-?int/i, 'Pre'], [/^inter/i, 'Inter'], [/^upper/i, 'Upper'], [/^starter/i, 'Start']];
  const short = (n) => { const x = SHORT.find(([r]) => r.test(n)); return x ? x[1] : (n.split(' ')[0].length > 1 ? n.split(' ')[0] : n).slice(0, 6).trim(); };
  function weekLines() {
    const all = WK.map((x, di) => on(di)), flat = all.flat(), A0 = Math.min(DAY0, ...flat.map((b) => Math.floor(b.f / 120) * 120)), A1 = Math.min(1440, Math.max(DAY1, ...flat.map((b) => Math.ceil(endOf(b) / 120) * 120))), K = 0.68, H = (A1 - A0) * K, y = (m) => ((Math.min(m, A1) - A0) * K).toFixed(1), use = {}, hrs = [];
    for (let h = A0; h <= A1; h += 60) hrs.push(h);
    const cols = all.map((l, di) => { const blocks = l.map((b) => { const a = act(b.a), c = hits(l, b.f, endOf(b), [b.id]), side = c.length ? (c.every((x) => l.indexOf(b) < l.indexOf(x)) ? ' lf' : ' rt') : '', hol = brk(b, di); if (!hol) use[a.id] = (use[a.id] || 0) + sum(b.p); let t = b.f;
        const parts = b.p.map((p, i) => { const f = t, h = p.m * K; t += p.m;
          if (p.main) return `<span class="m" style="flex:${p.m} 0 0">${h >= 62 ? icoOf(a.n, a.les ? 'board' : 'calendar') : ''}${h >= 16 ? `<b${short(a.n).length > 5 ? ' class="sm"' : ''}>${esc(short(a.n))}</b>` : ''}${h >= 36 ? `<small class="num">${ck(f)}</small>` : ''}</span>`;
          return `<span style="flex:${p.m} 0 0">${h >= 18 ? (isTr(p) ? glyph(i === b.p.length - 1 ? 'house' : 'bus') : icoOf(p.n, 'clock')) : ''}${h >= 42 ? `<small class="num">${ck(f)}</small>` : ''}</span>`; }).join('');
        return `<button class="bk${side}${hol ? ' hol' : ''}" style="${schVar(hol ? '#E6E8ED' : a.c)};top:${y(b.f)}px;height:${(y(endOf(b)) - y(b.f)).toFixed(1)}px" data-act="s2-wedit" data-v="${di}" data-id="${b.id}" aria-label="${esc(a.n)} ${WEEK[di]} ${range(b.f, endOf(b))}">${parts}</button>`; }).join('');
      const free = gaps(di).map((g) => { const h = (g[1] - g[0]) * K; return `<button class="fr" style="top:${y(g[0])}px;height:${h.toFixed(1)}px" data-act="s2-gap" data-v="${di}|${g[0]}|${g[1]}|${WO}" aria-label="Free ${WEEK[di]} ${range(g[0], g[1])}">${h >= 18 ? `<b class="num">${(h >= 34 ? du(g[1] - g[0]).replace(' ', '<br>') : g[1] - g[0] < 60 ? du(g[1] - g[0]) : '')}</b>` : ''}</button>`; }).join('');
      return `<div class="cl${isNow(di) ? ' now' : ''}">${free}${blocks}${isNow(di) && nowMin() >= A0 && nowMin() <= A1 ? `<u style="top:${y(nowMin())}px"></u>` : ''}</div>`; }).join('');
    const head = WK.map((n, di) => `<button class="${isNow(di) ? 'now' : ''}" data-act="s2-open" data-v="${di}" aria-label="Open ${WEEK[di]}"><small>${n}</small><b class="num">${addDays(mon(WO), di).getDate()}</b></button>`).join('');
    const acts = D.acts.filter((a) => use[a.id]).sort((a, b) => use[b.id] - use[a.id]), max = acts.length ? use[acts[0].id] : 1;
    return `<section class="card s2-wk"><div class="hd"><span></span>${head}</div><div class="gr" style="height:${H}px"><div class="ax num" aria-hidden="true">${hrs.map((h) => `<span class="${(h - A0) % 120 ? 'half' : ''}" style="top:${y(h)}px">${(h - A0) % 120 ? '' : h / 60}</span>`).join('')}</div>${cols}</div></section>
      ${acts.length ? `<h2 class="s2-h2">Time spent</h2><section class="card s2-use">${acts.map((a) => `<div style="--c: ${a.c}">${picOf(a.n, a.les ? 'board' : 'cal')}<span><b>${esc(a.n)}</b><u style="width:${Math.max(4, use[a.id] / max * 100)}%"></u></span><em class="num">${du(use[a.id])}</em></div>`).join('')}</section>` : ''}${holBox()}`;
  }
  const body = () => (!hasSchedule() ? scheduleEmpty() : `${nav()}${UI.sView === 'week' ? weekLines() : weekStrip(UI.sDay) + `<div class="dday pager${UI.sDir ? (UI.sDir > 0 ? ' from-r' : ' from-l') : ''}" id="dday">${dayBody(UI.sDay)}</div>`}`);
  PAGES.schedule.render = () => `<header class="lt"><div><h1>Schedule</h1></div><div class="lt-right">${UI.sView === 'day' && on(UI.sDay).length ? '<button class="s2-mvb" data-act="s2-move" aria-label="Move blocks of this day"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 19V5M4.500 8.500 8 5l3.500 3.500M16 5v14M12.500 15.500 16 19l3.500-3.500"/></svg></button>' : ''}<div class="seg sm sched-seg">${segButtons('sched-view', [['day', 'Day'], ['week', 'Week']], UI.sView)}</div></div></header>${body()}`;

  /* ---------- the one short form ---------- */
  const start = () => F.mf - sum(F.p.slice(0, mi(F.p))), finish = () => start() + sum(F.p);
  const sibs = (b) => D.items.filter((x) => !b.date && !x.date && x.id !== b.id && x.a === b.a && mFrom(x) === mFrom(b) && mLen(x) === mLen(b));
  const freshC = () => { const used = new Set(D.acts.map((a) => schAt(a.c)[0])), i = [0, 9, 6, 11, 4, 7, 13, 1, 5, 10, 3, 14, 2, 8, 17, 12, 18, 16, 15, 19].find((k) => !used.has(k)); return SCH_COLORS[i === undefined ? 19 : i].s[1]; };
  // 20 colors; the chosen one shows its four shades
  function colorBox(name) {
    const [ci, si] = schAt(F.sc), C = SCH_COLORS[ci], same = D.acts.filter((x) => x.id !== F.a && x.c === F.sc).map((x) => x.n);
    return `<div class="s2-col"><button class="hd" data-act="s2-pal" aria-expanded="${F.pal}"><i style="--c: ${F.sc}"></i><b>Color</b><span>${C.n}${si === 1 ? '' : ', ' + SHADES[si].toLowerCase()}</span><em>${F.pal ? 'Close' : 'Change'}</em></button>
      ${F.pal ? `<div class="s2-pal">${SCH_COLORS.map((x, i) => `<button class="${i === ci ? 'on' : ''}" style="--c: ${x.s[i === ci ? si : 1]}" data-act="s2-pc" data-v="${i}" aria-label="${x.n}"></button>`).join('')}</div>
      <div class="s2-sh">${C.s.map((c, j) => `<button class="${j === si ? 'on' : ''}" style="${schVar(c)}" data-act="s2-ps" data-v="${j}">${SHADES[j]}</button>`).join('')}</div><p class="hint">${same.length ? `${esc(same.join(' and '))} ${same.length > 1 ? 'have' : 'has'} this color too. ` : ''}Every ${esc(name)} block gets this color.</p>` : ''}</div>`;
  }
  function openForm(o) {
    const b = o.id && D.items.find((x) => x.id === o.id);
    F = b ? { id: b.id, di: UI.sDay, wo: WO, a: b.a, days: new Set([b.date ? UI.sDay : b.d]), once: TW || !!b.date, mf: mFrom(b), p: b.p.map((x) => ({ ...x })), sib: Object.fromEntries(sibs(b).map((x) => [x.d, x.id])), nw: '', open: -1, sc: act(b.a).c, pal: false, les: false }
      : { di: o.di, wo: o.wo === undefined ? WO : o.wo, a: D.acts.some((x) => x.id === D.last) ? D.last : D.acts.length ? D.acts[0].id : 'new', days: new Set([o.di]), once: TW, mf: o.f, p: [{ m: o.m, main: 1 }], sib: {}, nw: '', open: -1, pal: false, les: false };
    if (!F.sc) F.sc = F.a === 'new' ? freshC() : act(F.a).c;
    openSheet(form(), null);
  }
  const step = (k, v, l) => `<button class="tbtn" data-s2st="${k}|${v}" aria-label="${l}">${glyph(v < 0 ? 'minus' : 'plus')}</button>`;
  function warn() {
    const own = F.id ? [F.id, ...Object.values(F.sib)] : [], out = [];
    dayList(F.days).forEach((d) => hits(on(d, F.wo), start(), finish(), own).forEach((b) => out.push(`${act(b.a).n} (${WK[d]} ${range(b.f, endOf(b))})`)));
    return out.length ? `<div class="s2-warn"><b>Same time as ${esc([...new Set(out)].slice(0, 3).join(', '))}</b><span>You can still save it. Both will be shown.</span></div>` : '';
  }
  function form() {
    const a = act(F.a), m = mi(F.p), name = F.a === 'new' ? F.nw || 'New' : a.n, d = dayList(F.days); let t = start();
    const parts = F.p.map((p, i) => { const at = t; t += p.m;
      if (p.main) return `<div class="s2-p main"><span class="num">${ck(at)}</span><i></i><b>${esc(name)}</b><small class="num">${du(p.m)}</small></div>`;
      return `<div class="s2-p"><span class="num">${ck(at)}</span><i></i><button class="nm" data-act="s2-popen" data-v="${i}">${esc(p.n)}</button>${step('p' + i, -5, p.n + ' shorter')}<b class="num">${du(p.m)}</b>${step('p' + i, 5, p.n + ' longer')}</div>${F.open === i ? `<div class="s2-pe"><input data-s2n="${i}" value="${esc(p.n)}" maxlength="24" aria-label="Name of this part"><button data-act="s2-pup" data-v="${i}" ${i ? '' : 'disabled'}>Earlier</button><button data-act="s2-pdn" data-v="${i}" ${i < F.p.length - 1 ? '' : 'disabled'}>Later</button><button class="x" data-act="s2-pdel" data-v="${i}">Remove</button></div>` : ''}`; }).join('');
    const orig = F.id && D.items.find((x) => x.id === F.id), sib = Object.keys(F.sib).map(Number).filter((j) => !F.days.has(j)), when = d.map((j) => `${WK[j]} ${dLab(j, F.wo)}`).join(', ');
    const hint = !d.length ? 'Choose at least one day.' : F.once ? (orig && !orig.date ? `Only ${when} changes. The other weeks stay as they are.` : `Only on ${when}. After that it is gone.`) : sib.length ? `It is at the same time on ${sib.map((j) => WEEK[j]).join(' and ')} too. Tick ${sib.length > 1 ? 'them' : 'it'} to change all.` : `Every ${d.map((j) => WEEK[j]).join(', ')}.`;
    return sheetHead(F.id ? 'Change block' : 'New block', '<button data-act="close-sheet">Cancel</button>', `<button data-act="s2-save" ${d.length ? '' : 'disabled'}>${F.id ? 'Save' : 'Add'}</button>`) + `<div class="sheet-body s2-form" style="${schVar(F.sc)}">
      <div class="form-label">What</div><div class="act-pick">${D.acts.map((x) => `<button class="${F.a === x.id ? 'on' : ''}" style="--c: ${F.a === x.id ? F.sc : x.c}" data-act="s2-a" data-v="${x.id}"><i></i>${esc(x.n)}</button>`).join('')}<button class="add" data-act="s2-a" data-v="new">${glyph('plus')}New</button></div>
      ${F.a === 'new' ? `<input class="s2-in" data-s2n="new" placeholder="Name, for example Dentist" value="${esc(F.nw)}" maxlength="24" aria-label="Name of the new activity"><div class="s2-seg s2-kind three">${['My own', 'Group', 'One student'].map((x, i) => `<button class="${(F.les || 0) === i ? 'on' : ''}" data-act="s2-kind" data-v="${i}">${x}</button>`).join('')}</div><p class="hint">${F.les ? (F.les === 2 ? 'Type the student’s name. The lessons appear in Teacher under Individual; set the level and price there.' : 'The group appears in Teacher; add its students, level and price there.') : 'Only in Budget. Teacher never shows it.'}</p>` : `<button class="s2-nm" data-act="s2-name">${a.les ? 'Lesson, shared with Teacher' : 'Only in Budget'}<b>Rename or delete</b></button>`}
      ${colorBox(name)}
      <div class="form-label">${F.once ? `Only ${dLab(0, F.wo)} – ${dLab(6, F.wo)}` : 'Every week'}</div>
      <div class="s2-days">${WK.map((n, i) => `<button class="${F.days.has(i) ? 'on' : ''}${F.sib[i] && !F.once ? ' sib' : ''}" data-act="s2-d" data-v="${i}">${n}${F.once ? `<small class="num">${addDays(mon(F.wo), i).getDate()}</small>` : ''}</button>`).join('')}</div><p class="hint">${hint}</p>
      <div class="form-label">Time</div><div class="group plain"><div class="row field trow"><span>Starts</span>${step('f', -15, 'Start earlier')}<label class="tval"><b class="num">${ck(F.mf)}</b><input type="time" data-s2time="f" value="${hhmm(F.mf)}" aria-label="Start time"></label>${step('f', 15, 'Start later')}</div>
      <div class="row field trow"><span>Ends</span>${step('e', -15, 'End earlier')}<label class="tval"><b class="num">${ck(F.mf + F.p[m].m)}</b><input type="time" data-s2time="e" value="${hhmm((F.mf + F.p[m].m) % 1440)}" aria-label="End time"></label>${step('e', 15, 'End later')}</div></div>
      <div class="form-label">Inside the block</div><div class="group plain s2-parts">${parts}<p class="s2-all num">${du(finish() - start())} in total, until ${ck(t)}</p></div>
      <div class="s2-add">${F.p.some(isTr) ? '' : '<button data-act="s2-padd" data-v="both">+ Travel there and back</button>'}${['Lunch|30', 'Library|60', 'Break|15', F.p.some(isTr) ? 'Travel|30' : '', '|30'].filter(Boolean).map((x) => `<button data-act="s2-padd" data-v="${x}">+ ${x.split('|')[0] || 'Own part'}</button>`).join('')}</div>
      ${a.les && F.p.length > 1 ? '<p class="hint">Teacher gets only the time of the lesson itself, without travel and other parts.</p>' : ''}${warn()}<div class="actions"><button class="btn" data-act="s2-save" ${d.length ? '' : 'disabled'}>${F.id ? 'Save' : 'Add'}</button>
      ${orig ? (orig.date ? '<button class="btn danger" data-act="s2-del" data-v="all">Delete</button>' : `<button class="btn danger" data-act="s2-del" data-v="one">Delete only on ${dLab(F.di)}</button>${TW ? '' : `<button class="btn danger" data-act="s2-del" data-v="all">Delete every ${WEEK[orig.d]}</button>`}`) : ''}</div></div>`;
  }
  const redo = () => { if (sheet) { refreshSheet(form(), null); sheet.dirty = true; } };
  const fits = () => { const p0 = sum(F.p.slice(0, mi(F.p))); F.mf = clamp(F.mf, p0, Math.max(p0, 1440 - sum(F.p) + p0)); };
  function stepF(k, v) {
    const s15 = (x) => (v > 0 ? Math.floor(x / 15) * 15 + 15 : Math.ceil(x / 15) * 15 - 15), m = F.p[mi(F.p)], room = 1440 - sum(F.p);
    if (k === 'f') F.mf = s15(F.mf); else if (k === 'e') m.m = clamp(s15(F.mf + m.m) - F.mf, 5, Math.min(m.m + 1440 - finish(), 1440)); else { const p = F.p[+k.slice(1)]; if (p) p.m = clamp(p.m + v, 5, p.m + Math.max(0, room)); }
    fits(); redo();
  }
  const mk = (d, o) => ({ id: uid2(d), a: F.a, d, date: '', f: start(), p: F.p.map((x) => ({ ...x })), off: [], ...o });
  function saveF() {
    if (!F.days.size) return;
    let made = null;
    if (F.a === 'new') { const n = F.nw.trim(); if (!n) return toast('Write a name first'); const old = D.acts.find((x) => x.n.toLowerCase() === n.toLowerCase()); if (old) F.a = old.id; else made = { id: (F.les ? 'Tb' : 'a') + uid(), name: n, color: F.les ? '#007AFF' : '#8E8E93', kind: F.les ? 'lesson' : 'other', groupId: null, sc: F.sc, ...(F.les === 2 ? { solo: 1 } : {}) }; }
    F.p.forEach((p) => { if (!p.main) p.n = (p.n || '').trim() || 'Part'; });
    const days = dayList(F.days), orig = F.id && D.items.find((x) => x.id === F.id);
    if (!made && act(F.a).les) { // Teacher keeps one lesson a day for a group
      const own = F.id ? [F.id, ...(F.once ? [] : Object.values(F.sib))] : [], two = days.find((d) => (F.once ? on(d, F.wo) : D.items.filter((x) => !x.date && x.d === d)).some((x) => x.a === F.a && !own.includes(x.id)));
      if (two !== undefined) return toast(`${act(F.a).n} already has a lesson on ${WEEK[two]}. Change that one`);
    }
    const back = snap(); let recolor = 0;
    if (made) { S.schedule.acts.push(made); F.a = made.id; } else { const x = S.schedule.acts.find((y) => y.id === F.a); if (x && x.sc !== F.sc) { x.sc = F.sc; recolor = 1; } }
    if (made || recolor) BR.pushColor(F.a, SCH_COLORS[schAt(F.sc)[0]].n);
    if (F.once) { if (orig && orig.date) D.items = D.items.filter((x) => x !== orig); else if (orig) orig.off = [...(orig.off || []), dateOf(F.di, WO)]; days.forEach((d) => D.items.push(mk(d, { date: dateOf(d, F.wo) }))); }
    else { const own = orig && !orig.date ? { ...F.sib, [orig.d]: orig.id } : {}; if (orig && (orig.date || !F.days.has(orig.d))) D.items = D.items.filter((x) => x !== orig);
      days.forEach((d) => { const it = own[d] && D.items.find((x) => x.id === own[d]); if (it) Object.assign(it, { a: F.a, f: start(), p: F.p.map((x) => ({ ...x })) }); else D.items.push(mk(d)); }); }
    D.last = F.a; keep(); if (F.once) WO = F.wo; if (!F.days.has(UI.sDay)) UI.sDay = days[0];
    const n = act(F.a).n; buzz(); closeSheet(); render(); undo(`${n} saved`, back);
  }
  const undo = (msg, back) => undoToast(msg, back);
  const dayList = (days) => [...days].sort((a, b) => a - b);

  /* ---------- move and stretch ---------- */
  const tlH = () => clamp(window.innerHeight - 250, 420, 640), lo = () => Math.min(DAY0, ...M.l.map((b) => Math.floor(b.f / 60) * 60)), hi = () => Math.max(DAY1, ...M.l.map((b) => Math.ceil(endOf(b) / 60) * 60));
  function openMove(di, held) { M = { di, l: on(di).map((b) => ({ ...b, p: b.p.map((x) => ({ ...x })), f0: b.f, e0: endOf(b) })), ask: false }; M.lo = lo(); M.hi = hi(); M.h = tlH(); M.k = M.h / (M.hi - M.lo); M.sel = held || ''; openSheet(moveHtml(), null); }
  function blockIn(b) {
    const a = act(b.a), clash = hits(M.l, b.f, endOf(b), [b.id]).length, many = b.p.length > 1;
    return `<div class="s2-b${M.sel === b.id ? ' sel' : ''}${clash ? ' clash' : ''}" data-mv="${b.id}" style="${schVar(a.c)};top:${(b.f - M.lo) * M.k}px;height:${sum(b.p) * M.k}px">${b.p.map((p) => `<i class="${p.main ? 'm' : ''}" style="flex:${p.m}">${p.main ? `<span><b>${esc(a.n)}</b> <small class="num">${range(mFrom(b), mFrom(b) + p.m)}</small></span>` : p.m * M.k >= 17 ? `<small>${esc(p.n)}</small>` : ''}</i>`).join('')}<u class="up" data-edge="up"></u><u class="dn" data-edge="dn"></u></div>`;
  }
  const changed = () => M.l.filter((b) => b.f !== b.f0 || endOf(b) !== b.e0);
  function moveHtml() {
    let h = ''; for (let t = M.lo; t <= M.hi; t += 60) h += `<div class="s2-h num" style="top:${(t - M.lo) * M.k}px"><span>${ck(t)}</span></div>`;
    const w = changed().some((b) => !b.date);
    return sheetHead(`${WEEK[M.di]} ${dLab(M.di)}`, '<button data-act="close-sheet">Cancel</button>', M.ask ? '' : '<button data-act="s2-msave">Done</button>') + `<div class="sheet-body s2-mb">${M.ask && w ? `<div class="s2-ask"><b>Change it for how long?</b><div><button data-act="s2-mdo" data-v="one">Only ${dLab(M.di)}</button><button class="on" data-act="s2-mdo" data-v="all">Every ${WEEK[M.di]}</button></div></div>` : '<p class="hint">Drag a block to move it. Pull its top or bottom line to stretch it.</p>'}
      <div class="s2-tl drag" style="height:${M.h}px">${h}<div class="s2-lane">${M.l.map(blockIn).join('')}</div></div></div>`;
  }
  function saveM(how) {
    if (TW) how = 'one';
    const c = changed(); if (!c.length) { closeSheet(); return; } if (!how && c.some((b) => !b.date)) { M.ask = true; refreshSheet(moveHtml(), null); return; }
    const back = snap(), k = dateOf(M.di, WO);
    c.forEach((b) => { const it = D.items.find((x) => x.id === b.id); if (!it) return; if (it.date || how === 'all') { it.f = b.f; it.p = b.p; } else { it.off = [...(it.off || []), k]; D.items.push({ id: uid2(it.d), a: it.a, d: it.d, date: k, f: b.f, p: b.p, off: [] }); } });
    keep(); closeSheet(); render(); undo(c.length > 1 ? `${c.length} blocks changed` : `${act(c[0].a).n} now ${range(mFrom(c[0]), mFrom(c[0]) + mLen(c[0]))}`, back);
  }
  let dr = null, hold = null, heldAt = 0;
  const grab = (id, edge, e) => { const b = M && M.l.find((x) => x.id === id); if (!b) return; M.sel = id; dr = { b, edge, y: e.clientY, pid: e.pointerId, f: b.f, m: mLen(b), last: 0 }; paint(); };
  const paint = () => { const l = sheet && $('.s2-lane', sheet.sh); if (l) l.innerHTML = M.l.map(blockIn).join(''); };
  document.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return;
    const mv = e.target.closest('[data-mv]'); if (mv && M) { const ed = e.target.closest('[data-edge]'); if (M.ask) { M.ask = false; refreshSheet(moveHtml(), null); } grab(mv.dataset.mv, ed && ed.dataset.edge, e); return; }
    const h = e.target.closest('#dday [data-hold]'); if (!h) return;
    const ev = { clientY: e.clientY, pointerId: e.pointerId }; hold = { x: e.clientX, y: e.clientY, id: e.pointerId, t: setTimeout(() => { hold = null; heldAt = Date.now(); buzz(); openMove(UI.sDay, h.dataset.hold); grab(h.dataset.hold, null, ev); }, 420) };
  }, true);
  document.addEventListener('pointermove', (e) => {
    if (hold && e.pointerId === hold.id && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > 9) { clearTimeout(hold.t); hold = null; }
    if (!dr || e.pointerId !== dr.pid) return; e.stopPropagation();
    const d = Math.round((e.clientY - dr.y) / M.k / 15) * 15; if (d === dr.last) return; dr.last = d; tick();
    const b = dr.b, p = b.p[mi(b.p)], tot = sum(b.p) - p.m;
    if (!dr.edge) b.f = clamp(dr.f + d, M.lo, M.hi - sum(b.p)); else if (dr.edge === 'dn') p.m = clamp(dr.m + d, 15, M.hi - b.f - tot); else { const m = clamp(dr.m - d, 15, dr.m + dr.f - M.lo); p.m = m; b.f = dr.f + dr.m - m; }
    paint();
  }, true);
  const up = (e) => { if (hold && e.pointerId === hold.id) { clearTimeout(hold.t); hold = null; } if (dr && e.pointerId === dr.pid) { dr = null; if (heldAt) heldAt = Date.now(); } };
  document.addEventListener('pointerup', up, true); document.addEventListener('pointercancel', up, true);
  document.addEventListener('touchmove', (e) => { if (dr) { if (e.cancelable) e.preventDefault(); e.stopPropagation(); } }, { capture: true, passive: false });
  document.addEventListener('contextmenu', (e) => { if (e.target.closest('[data-hold],[data-mv]')) e.preventDefault(); });
  document.addEventListener('click', (e) => { if (heldAt && Date.now() - heldAt < 400) { e.stopPropagation(); e.preventDefault(); } heldAt = 0; }, true); // letting go after a hold is not a tap

  /* ---------- buttons ---------- */
  let rep = 0; const stop = () => { clearTimeout(rep); rep = 0; };
  document.addEventListener('pointerdown', (e) => { const b = e.button > 0 ? null : e.target.closest('[data-s2st]'); if (!b || !F) return; e.preventDefault(); const [k, v] = b.dataset.s2st.split('|'); stepF(k, +v); tick(); let n = 0; const go = () => { stepF(k, +v); rep = setTimeout(go, ++n > 5 ? 70 : 140); }; rep = setTimeout(go, 420); });
  ['pointerup', 'pointercancel'].forEach((t) => document.addEventListener(t, stop));
  document.addEventListener('click', (e) => { const b = e.detail === 0 && e.target.closest('[data-s2st]'); if (b && F) { const [k, v] = b.dataset.s2st.split('|'); stepF(k, +v); } }); // keyboard
  document.addEventListener('click', (e) => { const i = e.target.closest('[data-s2time]'); if (i) try { i.showPicker(); } catch (x) { /* the phone opens its own */ } });
  document.addEventListener('input', (e) => { const k = e.target.dataset && e.target.dataset.s2n; if (k === undefined || !F) return; if (k === 'new') F.nw = e.target.value; else F.p[+k].n = e.target.value; });
  document.addEventListener('change', (e) => { const k = e.target.dataset && e.target.dataset.s2time; if (!k || !F || !e.target.value) return; const t = parseTime(e.target.value), m = F.p[mi(F.p)]; if (k === 'f') F.mf = t; else m.m = Math.max(5, (t <= F.mf ? 1440 : t) - F.mf); if (sum(F.p) > 1440) m.m = 60; fits(); redo(); });
  const swap = (i, j) => { [F.p[i], F.p[j]] = [F.p[j], F.p[i]]; F.open = j; fits(); redo(); };
  Object.assign(ACTIONS, {
    's2-edit': (a, v, id) => openForm({ id }), 's2-gap': (a, v) => { const [di, x, y, wo] = v.split('|').map(Number); const f = isNow(di) ? Math.min(Math.max(x, Math.ceil(nowMin() / 15) * 15), y - 10) : x; UI.sDay = di; openForm({ di, wo, f, m: Math.min(60, y - f) }); },
    's2-move': () => openMove(UI.sDay), 's2-msave': () => saveM(), 's2-mdo': (a, v) => saveM(v), 's2-addfix': () => openNew(),
    's2-tw': (a, v) => { WO = +v; TW = true; UI.sDay = WO ? 0 : todayIdx(); closeSheet(); window.scrollTo(0, 0); render(); }, 's2-tdone': () => { leaveTW(); render(); },
    's2-tclear': () => { const back = snap(), k = new Set(wkKeys(WO)); D.items = D.items.filter((b) => !b.date || !k.has(b.date)); D.items.forEach((b) => { b.off = b.off.filter((x) => !k.has(x)); }); keep(); render(); undo('Fixed schedule again', back); },
    's2-wedit': (a, v, id) => { UI.sDay = +v; openForm({ id }); }, 's2-open': (a, v) => { UI.sDay = +v; UI.sView = 'day'; render(); },
    's2-a': (a, v) => { F.a = v; F.sc = v === 'new' ? freshC() : act(v).c; redo(); if (v === 'new') { const i = $('[data-s2n="new"]', sheet.sh); if (i) i.focus(); } },
    's2-d': (a, v) => { const i = +v; if (F.days.has(i)) F.days.delete(i); else F.days.add(i); redo(); },
    's2-popen': (a, v) => { F.open = F.open === +v ? -1 : +v; redo(); }, 's2-pup': (a, v) => swap(+v, +v - 1), 's2-pdn': (a, v) => swap(+v, +v + 1), 's2-pdel': (a, v) => { F.p.splice(+v, 1); F.open = -1; redo(); },
    's2-padd': (a, v) => { if (sum(F.p) > 1200) return toast('The day is full'); if (v === 'both') { F.p.unshift({ n: 'Travel', m: 30 }); F.p.push({ n: 'Travel', m: 30 }); F.open = -1; } else { const [n, m] = v.split('|'), l = F.p.length, at = n !== 'Travel' && l > 1 && isTr(F.p[l - 1]) ? l - 1 : l; F.p.splice(at, 0, { n, m: +m }); F.open = n ? -1 : at; } fits(); redo(); if (v === '|30') { const i = $('.s2-pe input', sheet.sh); if (i) i.focus(); } },
    's2-pal': () => { F.pal = !F.pal; const d = sheet && sheet.dirty; redo(); if (sheet) sheet.dirty = d; }, 's2-pc': (a, v) => { F.sc = SCH_COLORS[+v].s[1]; tick(); redo(); }, 's2-ps': (a, v) => { F.sc = SCH_COLORS[schAt(F.sc)[0]].s[+v]; tick(); redo(); },
    's2-kind': (a, v) => { F.les = +v; redo(); },
    's2-name': () => { const K = F, id = F.a; openActForm(id, (n) => { F = K; F.a = D.acts.some((x) => x.id === n) ? n : id; openSheet(form(), null); }); },
    's2-save': saveF, 's2-del': (a, v) => { const it = D.items.find((x) => x.id === F.id), back = snap(); if (!it) return; if (v === 'one') it.off = [...(it.off || []), dateOf(F.di, WO)]; else D.items = D.items.filter((x) => x !== it); keep(); closeSheet(); render(); undo(`${act(it.a).n} deleted`, back); },
  });
  const leaveTW = () => { if (TW) { TW = false; WO = 0; UI.sDay = todayIdx(); return true; } };
  { const _st = showTab; showTab = function (tab) { if (tab !== 'schedule' && leaveTW()) keepEpoch++; return _st.apply(this, arguments); }; } // eslint-disable-line no-global-assign
  const _fab = ACTIONS.fab; ACTIONS.fab = function () { if (UI.tab !== 'schedule' || !_fab) return _fab.apply(this, arguments); if (TW || !hasSchedule()) openNew(); else addSheet(); };
  const openNew = () => { const di = UI.sDay, n = Math.ceil(nowMin() / 15) * 15, g = gaps(di).map((x) => [isNow(di) ? Math.max(x[0], n) : x[0], x[1]]).find((x) => x[1] - x[0] >= 60); openForm({ di, f: g ? g[0] : 1080, m: 60 }); };
  window.S2 = { get D() { return D; }, on, gaps, get F() { return F; }, get M() { return M; }, set WO(v) { WO = v; } };
})();
