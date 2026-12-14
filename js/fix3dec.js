'use strict';
/* fix3dec (3 Dec 2026, user): "If I add money from the Teacher app it doesn't split as I wanted. Sometimes it works, sometimes not."
   Cause: splitPlan gave a goal its % only while there was free money. After spending more than the free money (Home showed
   "Free to spend 0", really below zero) a payment went 100% into covering that, and the goals got nothing. Now money in the SAME
   currency always gives every goal its % (it still stops when a goal is full). Free to spend may go below zero: Home says so.
   A $ goal from so'm money still only gets dollars you really have (unchanged). Also: the Teacher pop-up keeps what you skipped
   (Settings key tbSkipped), so a payment skipped by mistake can be added later. Loaded last. */
splitPlan = function (d) { // eslint-disable-line no-global-assign
  if (d.type !== 'in' || d.noSplit || !(d.amount > 0) || !splitGoals().length) return [];
  const free = { UZS: freeMoney('UZS'), USD: freeMoney('USD') };
  const old = d.id ? S.tx.find((t) => t.id === d.id) : null;
  if (old) for (const c of ['UZS', 'USD']) free[c] -= delta(old, c);
  const base = new Map();
  for (const g of S.goals) {
    const mine = g.contribs.reduce((a, c) => a + (c.auto && c.auto === d.id ? c.amount : 0), 0);
    free[g.currency] += mine;
    base.set(g, goalSaved(g) - mine);
  }
  free[d.currency] += d.amount;
  return splitGoals().map((g) => {
    const cur = g.currency, same = cur === d.currency;
    const want = same ? roundCur((d.amount * g.auto) / 100, cur) : somRate() ? roundCur(conv((d.amount * g.auto) / 100, d.currency, cur), cur) : 0;
    const left = g.open ? Infinity : Math.max(0, g.target - base.get(g) - goalPaid(g));
    const part = roundCur(Math.max(0, Math.min(want, left, same ? Infinity : free[cur])), cur);
    free[cur] -= part;
    const why = part >= want ? '' : left <= 0.004 ? 'full' : part >= left - 0.004 ? 'fills' : 'free';
    const inCur = part >= want ? (d.amount * g.auto) / 100 : same ? part : conv(part, cur, d.currency);
    return { g, pct: g.auto, want, part, why, inCur };
  });
};
{ // ----- Skipped payments from the Teacher app -----
  const money = (n) => fmt(n, 'UZS', { bare: true });
  const TB = 'teacher-to-budget', DAYS = 90;
  const inbox = () => { try { const l = JSON.parse(localStorage.getItem(TB) || '[]'); return Array.isArray(l) ? l : []; } catch (e) { return []; } };
  const setInbox = (l) => { try { if (l.length) localStorage.setItem(TB, JSON.stringify(l)); else localStorage.removeItem(TB); } catch (e) { /* full */ } };
  const skipped = () => {
    const cut = Date.now() - DAYS * 864e5, l = Array.isArray(S.settings.tbSkipped) ? S.settings.tbSkipped : [];
    return l.filter((x) => x && x.id && +x.amount > 0 && (x.at || 0) > cut && !S.tx.some((t) => t.tpid === x.id) && !inbox().some((y) => y.id === x.id));
  };
  const keep = (items) => { const l = skipped(); items.forEach((x) => { if (x.op === 'add' && !l.some((y) => y.id === x.id)) l.unshift({ ...x, at: Date.now() }); }); S.settings.tbSkipped = l.slice(0, 60); };
  for (const k of ['tb-skip', 'tb-skipall']) {
    const f = ACTIONS[k];
    ACTIONS[k] = function (a, v) {
      const l = inbox().filter((x) => x.op === 'add' && (k === 'tb-skipall' || x.id === v));
      keep(l); return f.apply(this, arguments);
    };
  }
  function skippedHtml() {
    const l = skipped();
    return sheetHead('Skipped payments', '<button data-act="close-sheet">Done</button>', '') + `<div class="sheet-body">
      <p class="hint" style="margin-top:0">Payments from the Teacher app you answered “Already counted”. If one was a mistake, add it now. They stay here for ${DAYS} days.</p>
      ${l.map((x) => `<div class="br-line"><div class="br-lh">${letterTile(x.person || '?', '#8E8E93')}<div class="tx"><b>${esc(x.person)} · ${money(x.amount)} so'm</b><small>${esc(x.group || '')} · ${esc(ymLabel(x.m))} · skipped ${shortDate(new Date(x.at).toISOString().slice(0, 10))}</small></div></div>
        <div class="br-two"><button class="br-yes" data-act="tbs-add" data-v="${esc(x.id)}">Add to my balance</button><button data-act="tbs-drop" data-v="${esc(x.id)}">Remove</button></div></div>`).join('') || '<p class="hint">Nothing skipped.</p>'}</div>`;
  }
  Object.assign(ACTIONS, {
    'tbs-open': () => openSheet(skippedHtml(), null),
    'tbs-add': (a, v) => { // back into the Teacher pop-up, where Add works as always (split into goals included)
      const x = skipped().find((y) => y.id === v); if (!x) return;
      const { at, ...item } = x; setInbox(inbox().concat([item]));
      S.settings.tbSkipped = (S.settings.tbSkipped || []).filter((y) => y.id !== v); save();
      ACTIONS['tb-open']();
    },
    'tbs-drop': (a, v) => {
      const was = S.settings.tbSkipped || []; S.settings.tbSkipped = was.filter((y) => y.id !== v); save(); render();
      if (skipped().length) refreshSheet(skippedHtml(), null); else closeSheet();
      undoToast('Removed from the list', () => { S.settings.tbSkipped = was; });
    },
  });
  const P = PAGES.history, _r = P.render;
  P.render = function () {
    const h = _r.apply(this, arguments), l = skipped(); if (!l.length) return h;
    const card = `<button class="tbs-card" data-act="tbs-open"><span class="ic sm" style="--c:#FF9500">${glyph('clock')}</span><span class="tbs-t"><b>${l.length} skipped payment${l.length === 1 ? '' : 's'} from Teacher</b><small>${money(l.reduce((q, x) => q + +x.amount, 0))} so'm · tap to check</small></span><span class="tbs-chev">›</span></button>`;
    const i = h.indexOf('</div>', h.indexOf('</header>')); return i < 0 ? card + h : h.slice(0, i + 6) + card + h.slice(i + 6);
  };
}
{ // ----- every goal its own color (user: "they are just repeating one another"). Only goals with no color of their own; once. -----
  const APPLE = ['#007AFF', '#FF9500', '#AF52DE', '#FF2D55', '#00C7BE', '#5856D6', '#FFCC00', '#32ADE6', '#FF3B30', '#A2845E', '#30B0C7', '#34C759'];
  const HEXC = /^#[0-9a-f]{6}$/i;
  const FAMS = [['#007AFF', '#0A84FF', '#409CFF', '#0040DD', '#32ADE6', '#5AC8FA', '#64D2FF', '#70D7FF', '#0071A4'], ['#34C759', '#30D158', '#30DB5B', '#248A3D'], ['#AF52DE', '#BF5AF2', '#DA8FFF', '#8944AB'], ['#5856D6', '#5E5CE6', '#7D7AFF', '#3634A3'], ['#FF3B30', '#FF453A', '#FF6961', '#D70015'], ['#FF9500', '#FF9F0A', '#FFB340', '#C93400'], ['#00C7BE', '#63E6E2', '#66D4CF', '#30B0C7', '#40C8E0']];
  const fam = (c) => { const u = String(c).toUpperCase(), i = FAMS.findIndex((l) => l.includes(u)); return i < 0 ? u : 'f' + i; };
  function uniqueGoalColors() {
    const inC = (getComputedStyle(document.documentElement).getPropertyValue('--in').trim() || '#34C759').toUpperCase();
    const used = new Set([fam(inC)]); let changed = false;
    const goals = (S.goals || []).filter((g) => !g.paid);
    goals.filter((g) => HEXC.test(g.color || '')).forEach((g) => used.add(fam(g.color)));
    goals.filter((g) => !HEXC.test(g.color || '')).forEach((g) => {
      const c = goalIcon(g).c.toUpperCase();
      if (!used.has(fam(c))) { used.add(fam(c)); return; }
      const n = APPLE.find((x) => !used.has(fam(x))); if (!n) return;
      g.color = n; used.add(fam(n)); changed = true;
    });
    if (changed) save();
  }
  const H = PAGES.home, _hr = H.render;
  H.render = function () { try { uniqueGoalColors(); } catch (e) { /* colors stay */ } return _hr.apply(this, arguments); };
}
{ // ----- category pictures (3 Dec 2026, user picked "iPhone app icons", drawn by Gemini): icons/cat/<id>.png -----
  // Only the built-in categories that still have their first icon; a category he made himself keeps its symbol.
  const PICS = new Set(['salary', 'lessons', 'family', 'gift', 'sidework', 'business', 'refund', 'debt', 'other_in', 'groceries', 'eating', 'transport', 'home', 'bills', 'phone', 'clothes', 'health', 'education', 'fun', 'gifts', 'other_out']);
  const DEF = {}; ['in', 'out'].forEach((t) => DEFAULT_CATS[t].forEach((c) => { DEF[c.id] = c.g; }));
  window.catIc = function (c, cls = '') {
    if (c && PICS.has(c.id) && DEF[c.id] === c.g && !window.F3_NO_PICS) return `<span class="ic pic ${cls}" data-g="${c.g}"><img src="icons/cat/${c.id}.png" alt="" draggable="false"></span>`;
    return ic(c.g, c.c, cls);
  };
}
{ // ----- Schedule, Week: the same day cards, 3 in a row (3 Dec 2026, user): Mon Tue Wed / Thu Fri Sat / Sun -----
  weekHtml = function () { // eslint-disable-line no-global-assign
    const today = todayIdx();
    const cards = WK.map((short, di) => {
      const p = dayPlan(di), L = lessonsIn(p), free = freeIn(p);
      const rows = p.map((b) => (b.a.kind === 'free'
        ? `<button class="w3li free" data-act="sched-block" data-id="${b.id}" data-day="${di}"><span class="t num">${clock(b.from)}</span><i></i><span class="n num">${durText(b.dur)}</span></button>`
        : `<button class="w3li ${b.a.kind}${b.brk ? ' brk' : ''}" style="--c:${b.a.color}" data-act="sched-block" data-id="${b.id}" data-day="${di}"><span class="t num">${clock(b.from)}</span><i></i><span class="n">${esc(b.a.name)}</span></button>`)).join('');
      return `<section class="card w3day ${di === today ? 'today' : ''}">
        <button class="w3h" data-act="sched-open-day" data-v="${di}"><b>${short}</b>${p.length ? `<small class="num">${clock(p[0].from)}–${clock(p[p.length - 1].to)}</small>` : '<small>Free day</small>'}</button>
        ${rows}${p.length ? `<div class="w3f">${L.length ? `${L.length} lesson${L.length === 1 ? '' : 's'}<br>` : ''}${free ? `<b>${durText(free)} free</b>` : 'no free time'}</div>` : ''}
      </section>`;
    });
    return `<div class="w3grid">${cards.join('')}</div>`;
  };
}
{ // ----- "Already counted" asks first, and its OK opens only after 3 seconds (3 Dec 2026, user) -----
  const list = () => { try { const l = JSON.parse(localStorage.getItem('teacher-to-budget') || '[]'); return Array.isArray(l) ? l : []; } catch (e) { return []; } };
  const so = (n) => fmt(n, 'UZS');
  function askWait(title, msg) {
    const p = ask({ title, msg, ok: 'OK, already counted', cancel: 'Cancel' });
    const b = [...document.querySelectorAll('#dialog-root .dlg button[data-r="1"]')].pop();
    if (b) {
      const txt = b.textContent; let n = 3; b.disabled = true; b.classList.add('f3-wait'); b.textContent = `${txt} (${n})`;
      const t = setInterval(() => { n--; if (n > 0) b.textContent = `${txt} (${n})`; else { clearInterval(t); b.disabled = false; b.classList.remove('f3-wait'); b.textContent = txt; } }, 1000);
      p.then(() => clearInterval(t));
    }
    return p;
  }
  for (const k of ['tb-skip', 'tb-skipall']) {
    const f = ACTIONS[k];
    ACTIONS[k] = async function (a, v) {
      const adds = list().filter((x) => x.op === 'add' && (k === 'tb-skipall' || x.id === v));
      if (!adds.length) return f.apply(this, arguments); // ("Keep it" on a removal asks nothing)
      const sum = adds.reduce((q, x) => q + +x.amount, 0);
      const ok = await askWait('Did you really count it already?', adds.length === 1
        ? `${adds[0].person} · ${so(sum)} will NOT be added to your balance. Tap OK only if this money is already in Budget.`
        : `These ${adds.length} payments · ${so(sum)} will NOT be added to your balance. Tap OK only if this money is already in Budget.`);
      if (ok === true) return f.call(this, a, v);
    };
  }
}
{ // ----- Free to spend below zero: "Take it from my goals" (3 Dec 2026, user said yes) -----
  // You spent more than your free money, so the goals hold more than you really have. This takes the missing money back out of the
  // goals, shared by how much each one holds (a goal never goes below 0). One line in each goal, Undo for 8 seconds.
  function plan() {
    const out = [];
    for (const cur of ['UZS', 'USD']) {
      const short = -freeMoney(cur); if (!(short > 0.004)) continue;
      const gs = S.goals.filter((g) => g.currency === cur && !g.paid && goalSaved(g) > 0), tot = gs.reduce((a, g) => a + goalSaved(g), 0); if (!tot) continue;
      let left = Math.min(short, tot);
      gs.sort((a, b) => goalSaved(b) - goalSaved(a)).forEach((g, i) => {
        const part = i === gs.length - 1 ? left : Math.min(left, roundCur((Math.min(short, tot) * goalSaved(g)) / tot, cur));
        if (part > 0) { out.push({ g, cur, part }); left = roundCur(left - part, cur); }
      });
    }
    return out;
  }
  window.f3TakeNote = () => { const p = plan(); return p.length ? p : null; };
  ACTIONS['f3-take'] = async () => {
    const p = plan(); if (!p.length) return toast('Nothing to fix: your free money is not below zero');
    const ok = await ask({ title: 'Take it from my goals?', msg: `You spent more than your free money. To match the money you really have:\n${p.map((x) => `${x.g.name} −${fmt(x.part, x.cur)}`).join('\n')}`, ok: 'Take it' });
    if (ok !== true) return;
    const lines = p.map((x) => { const c = { id: uid(), amount: -x.part, date: todayIso(), note: 'Taken back · spent more than free money' }; x.g.contribs.push(c); return [x.g, c]; });
    save(); render();
    undoToast('Taken from your goals', () => { lines.forEach(([g, c]) => { g.contribs = g.contribs.filter((y) => y !== c); }); });
  };
}
{ // ----- Schedule: your own items (Travel, University...) never share a color with a class or with each other (3 Dec 2026) -----
  const FAMS = [['#D70015', '#FF3B30', '#FF453A', '#FF6961'], ['#C93400', '#FF9500', '#FF9F0A', '#FFB340'], ['#B25000', '#FFCC00', '#FFD60A', '#FFD426', '#F2B705'],
    ['#248A3D', '#34C759', '#30D158', '#30DB5B'], ['#0C817B', '#00C7BE', '#63E6E2', '#66D4CF'], ['#008299', '#30B0C7', '#40C8E0', '#5DE6FF'],
    ['#0071A4', '#32ADE6', '#64D2FF', '#70D7FF'], ['#0040DD', '#007AFF', '#0A84FF', '#409CFF'], ['#3634A3', '#5856D6', '#5E5CE6', '#7D7AFF', '#7D6BF2'],
    ['#8944AB', '#AF52DE', '#BF5AF2', '#DA8FFF'], ['#D30F45', '#FF2D55', '#FF375F', '#FF6482'], ['#7F6545', '#A2845E', '#AC8E68', '#B59469'], ['#636366', '#8E8E93', '#48484A', '#AEAEB2']];
  const fam = (c) => { const u = String(c || '').toUpperCase(); const i = FAMS.findIndex((l) => l.includes(u)); return i < 0 ? u : 'f' + i; };
  const FREE = ['#007AFF', '#34C759', '#FF9500', '#AF52DE', '#FF2D55', '#00C7BE', '#FFCC00', '#5856D6', '#32ADE6', '#FF3B30', '#A2845E', '#30B0C7', '#8E8E93'];
  function uniqueActs() {
    const acts = (S.schedule && S.schedule.acts) || []; let changed = false;
    const used = new Set();
    acts.forEach((a) => { if (a.kind === 'free') return; const v = actView(a.id); if (a.kind === 'lesson' || v.group || isT(a.id)) used.add(fam(v.color)); });
    acts.forEach((a) => {
      if (a.kind === 'free' || a.kind === 'lesson' || a.groupId || isT(a.id)) return;
      if (!used.has(fam(a.color))) { used.add(fam(a.color)); return; }
      const c = FREE.find((x) => !used.has(fam(x))); if (!c) return;
      a.color = c; used.add(fam(c)); changed = true;
    });
    if (changed) save();
  }
  const P = PAGES.schedule, _r = P && P.render;
  if (_r) P.render = function () { try { uniqueActs(); } catch (e) { /* colors stay */ } return _r.apply(this, arguments); };
}
// the button under "How it's split": per currency (free dollars do not cover a so'm goal, and the other way round)
window.f3TakeBtn = function () {
  const short = ['UZS', 'USD'].map((c) => [c, -freeMoney(c)]).filter(([c, v]) => v > 0.004 && S.goals.some((g) => g.currency === c && !g.paid && goalSaved(g) > 0));
  if (!short.length) return '';
  return `<button class="f3-take" data-act="f3-take"><b>Spent ${short.map(([c, v]) => fmt(v, c)).join(' + ')} more than your free ${short.length > 1 ? 'money' : short[0][0] === 'USD' ? 'dollars' : "so'm"}</b><span>Take it from my goals ›</span></button>`;
};
{ // ----- the pictures follow a category's color from Settings > Look > Colors (3 Dec 2026, user) -----
  // Each colored pixel of the picture gets the chosen color's hue; its lightness and color strength move by the same step as the
  // background's, so the white drawing, the shine and the shading stay. Same color as the picture = untouched. Made once per
  // category + color (kept in memory), then every copy of that picture on the page is swapped.
  const DEFC = {}; ['in', 'out'].forEach((t) => DEFAULT_CATS[t].forEach((c) => { DEFC[c.id] = c.c; }));
  const toHsl = (r, g, b) => { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn; let h = 0;
    if (d) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return [(h * 60 + 360) % 360, d ? d / (1 - Math.abs(2 * l - 1)) : 0, l]; };
  const toRgb = (h, s, l) => { const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
    const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x]; return [(r + m) * 255, (g + m) * 255, (b + m) * 255]; };
  const hex = (c) => { const n = parseInt(c.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  // 13 Dec 2026 (audit B1): each re-colored picture is kept on the phone (like a photo), so it is made once, not on every start
  // (0.86 s each time before). Made at 128 px (shown at about 44 px), 4 times less work than the full 192 px picture.
  const LSK = 'f3tint-v1', done = new Map(), busy = new Set(); let store = {};
  try { store = JSON.parse(localStorage.getItem(LSK) || '{}') || {}; Object.keys(store).forEach((k) => done.set(k, store[k])); } catch (e) { store = {}; }
  const keep = (k, url) => { store[k] = url; try { localStorage.setItem(LSK, JSON.stringify(store)); } catch (e) { /* phone full: kept for this visit only */ } };
  function make(id, to) {
    const key = id + '|' + to; if (done.has(key) || busy.has(key)) return; busy.add(key);
    const im = new Image();
    im.onload = () => setTimeout(() => (window.requestIdleCallback || setTimeout)(() => { // 14 Dec (engine): when the phone is idle, after the opening
      try {
        const cv = document.createElement('canvas'), W = Math.min(128, im.width); cv.width = W; cv.height = Math.round(im.height * W / im.width); const x = cv.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, cv.width, cv.height);
        const d = x.getImageData(0, 0, cv.width, cv.height), p = d.data, ss = [], ls = [];
        for (let i = 0; i < p.length; i += 4 * 7) { if (p[i + 3] < 200) continue; const [, s, l] = toHsl(p[i], p[i + 1], p[i + 2]); if (s > 0.25) { ss.push(s); ls.push(l); } }
        ss.sort((a, b) => a - b); ls.sort((a, b) => a - b);
        const bs = ss[ss.length >> 1] || 0.5, bl = ls[ls.length >> 1] || 0.5, [th, ts, tl] = toHsl(...hex(to)), gray = ts < 0.15;
        for (let i = 0; i < p.length; i += 4) {
          if (!p[i + 3]) continue; const [, s, l] = toHsl(p[i], p[i + 1], p[i + 2]); if (s < 0.12 && l > 0.8) continue; // white drawing stays
          const ns = gray ? s * 0.08 : Math.min(1, s * (ts / bs)), nl = Math.min(0.97, Math.max(0.03, l + (tl - bl) * (s < 0.12 ? 0.3 : 1)));
          const [r, g, b] = toRgb(th, ns, nl); p[i] = r; p[i + 1] = g; p[i + 2] = b;
        }
        x.putImageData(d, 0, 0); done.set(key, cv.toDataURL('image/png')); keep(key, done.get(key));
        document.querySelectorAll(`img[data-tint="${key}"]`).forEach((el) => { el.src = done.get(key); });
      } catch (e) { /* the picture keeps its own color */ }
      busy.delete(key);
    }), 700);
    im.src = `icons/cat/${id}.png`;
  }
  const _ci = window.catIc;
  window.catIc = function (c, cls = '') {
    const h = _ci(c, cls); if (!c || !/class="ic pic/.test(h)) return h;
    const from = DEFC[c.id], to = String(fixC(c.c || from)).toUpperCase();
    if (!from || !/^#[0-9A-F]{6}$/.test(to) || to === from.toUpperCase()) return h;
    const key = c.id + '|' + to; make(c.id, to);
    return h.replace(`<img src="icons/cat/${c.id}.png"`, `<img data-tint="${key}" src="${done.get(key) || `icons/cat/${c.id}.png`}"`);
  };
}
