'use strict';
/* Money: Overview, History, Stats and Goals pages, the entry form, accounts, categories,
   the monthly report, settings, backup and demo data. */

// ================= Data helpers =================
function topPeople(type) {
  const m = new Map();
  for (const t of S.tx) {
    const p = (t.person || '').trim();
    if (t.type === type && p) m.set(p, (m.get(p) || 0) + 1);
  }
  return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map((e) => e[0]);
}

// A goal is an envelope: money put in (saved), money already paid out of it for the thing (paid —
// "I paid for it" lines, e.g. a first instalment of a fee), and what is still needed.
// 17 Nov 2026: a goal can be stopped for a while (goal.paused = the day it was paused). It keeps its money and its %, but takes
// nothing from money in and is never "behind" until it is turned back on. goalOn is the ONE test every place uses.
const goalOn = (g) => !g.paid && !g.paused;
const goalPaid = (g) => g.contribs.reduce((a, c) => a + (c.txId && c.amount < 0 ? -c.amount : 0), 0);
function goalStats(g) {
  const saved = goalSaved(g), paid = goalPaid(g), covered = saved + paid, cur = g.currency;
  if (g.paused && !g.paid) {
    const open = !!g.open, left = open ? 0 : Math.max(0, g.target - covered);
    return { open, paused: true, saved, paid, covered: open ? saved : covered, left, pct: !open && g.target > 0 ? clamp((covered / g.target) * 100, 0, 100) : 0,
      daysLeft: open ? null : daysBetween(todayIso(), g.deadline), pace: `Paused since ${medDate(g.paused)} · nothing goes in by itself`, status: ['off', 'Paused'] };
  }
  // Saving with no set amount: what's in it, and what went in this month.
  if (g.open) {
    const [from, to] = ymRange(ymNow());
    const month = g.contribs.reduce((a, c) => a + (c.amount > 0 && c.date >= from && c.date < to ? c.amount : 0), 0);
    return {
      open: true, saved, paid, covered: saved, left: 0, pct: 0, daysLeft: null, month,
      pace: month > 0 ? `<b>+${fmtG(month, cur)}</b> went in this month` : 'Nothing went in this month yet',
      status: ['good', 'No limit'],
    };
  }
  const left = Math.max(0, g.target - covered);
  const pct = g.target > 0 ? clamp((covered / g.target) * 100, 0, 100) : 0;
  const today = todayIso();
  const daysLeft = daysBetween(today, g.deadline);
  // (shown in the chosen currency, rounded up to whole thousands of so'm / whole dollars)
  const d = dispCur(cur), leftD = conv(left, cur, d), step = d === 'UZS' ? 1000 : 1;
  let pace, status;
  if (g.paid) return { saved, paid, covered, left: 0, pct: 100, daysLeft, pace: `Paid on ${medDate(g.paid)} 🎉`, status: ['good', '✓ Paid'] };
  if (covered >= g.target) { pace = 'All the money is there 🎉 — tap “I paid for it” when you pay'; status = ['good', '✓ Reached']; }
  else if (daysLeft < 0) { pace = `<b>${fmtG(left, cur)}</b> still to go`; status = ['warn', '! Date passed']; }
  else if (daysLeft === 0) { pace = `<b>${fmtG(left, cur)}</b> to go today`; status = ['warn', '! Due today']; }
  else {
    if (daysLeft >= 62) pace = `Put aside <b>${fmt(ceilTo(leftD / (daysLeft / 30.44), step), d)}</b> a month`;
    else if (daysLeft >= 14) pace = `Put aside <b>${fmt(ceilTo(leftD / (daysLeft / 7), step), d)}</b> a week`;
    else pace = `Put aside <b>${fmt(ceilTo(leftD / daysLeft, step), d)}</b> a day`;
    const start = g.start || iso(new Date(g.createdAt || Date.now()));
    const total = Math.max(1, daysBetween(start, g.deadline));
    const elapsed = clamp(daysBetween(start, today), 0, total);
    const expected = (g.target * elapsed) / total;
    status = covered >= expected * 0.97 ? ['good', '✓ On track'] : ['warn', '! Behind'];
  }
  return { saved, paid, covered, left, pct, daysLeft, pace, status };
}
// The goal as one bar: already paid (darker) · in the envelope · still needed (empty), with a key.
function goalBar(g, st, big) {
  if (st.open) return `<div class="g3-leg open"><div><i style="background:${goalIcon(g).c}"></i>In the envelope<b class="num">${fmtG(st.saved, g.currency)}</b></div></div>`;
  const c = goalIcon(g).c, w = (v) => (g.target > 0 ? clamp((v / g.target) * 100, 0, 100) : 0).toFixed(2);
  const paidC = `color-mix(in srgb, ${c} 55%, var(--text))`;
  const rows = [];
  if (st.paid > 0) rows.push(`<div><i style="background:${paidC}"></i>Already paid<b class="num">${fmtG(st.paid, g.currency)}</b></div>`);
  if (!g.paid || st.saved > 0) rows.push(`<div><i style="background:${c}"></i>In the envelope<b class="num">${fmtG(st.saved, g.currency)}</b></div>`);
  if (!g.paid) rows.push(`<div><i style="background:var(--fill)"></i>Still needed<b class="num">${fmtG(st.left, g.currency)}</b></div>`);
  return `<div class="g3${big ? ' big' : ''}">${st.paid > 0 ? `<i style="width:${w(st.paid)}%;background:${paidC}"></i>` : ''}${st.saved > 0 ? `<i style="width:${w(st.saved)}%;background:${c}"></i>` : ''}</div>
    <div class="g3-leg">${rows.join('')}</div>`;
}
// dated goals still filling (soonest first) · savings with no set amount · full · paid
const goalSort = (a, b) => {
  const rank = (g) => (g.paid ? 3 : g.paused ? 2.5 : g.open ? 1 : goalSaved(g) >= g.target ? 2 : 0);
  return rank(a) - rank(b) || (a.deadline || '').localeCompare(b.deadline || '');
};

// An exchange (dollars changed to so'm, or back): the money only changed its currency. With both currencies counted
// together it is never a gain or a loss on its day (audit B3).
const isExch = (t) => t.type === 'transfer' && t.toCurrency !== t.currency;
const flowIn = (t) => (isExch(t) ? 0 : deltaIn(t));
// cur 'ALL' = both currencies together, in the chosen currency (at the dollar rate).
function balanceSeries(cur, range) {
  const dv = cur === 'ALL' ? flowIn : (t) => delta(t, cur);
  const txs = (memo ? byDate() : S.tx.slice().sort(cmpDate)).filter((t) => dv(t) !== 0);
  const lastDate = txs.length ? txs[txs.length - 1].date : todayIso();
  const end = parseD(lastDate > todayIso() ? lastDate : todayIso());
  let start;
  if (range === '1M') start = addDays(end, -30);
  else if (range === '3M') start = addDays(end, -91);
  else if (range === '1Y') start = addDays(end, -365);
  else start = txs.length ? parseD(txs[0].date) : addDays(end, -30);
  if (daysBetween(iso(start), iso(end)) < 7) start = addDays(end, -7);
  const span = daysBetween(iso(start), iso(end));
  const step = span > 400 ? 7 : 1;
  // (what exchanges change at today's rate is counted from the start, so the line has no step on exchange days and still ends at the total)
  let bal = cur === 'ALL' ? conv(openingTotal('UZS'), 'UZS') + conv(openingTotal('USD'), 'USD') + S.tx.reduce((a, t) => a + (isExch(t) ? deltaIn(t) : 0), 0) : openingTotal(cur), i = 0;
  // money in goals left out of the total, as it was on each day
  const apart = S.goals.filter((g) => g.apart && (cur === 'ALL' || g.currency === cur))
    .flatMap((g) => g.contribs.map((c) => ({ date: c.date, v: cur === 'ALL' ? conv(c.amount, g.currency) : c.amount })))
    .sort(cmpDate);
  let j = 0, off = 0;
  const offTo = (d) => { while (j < apart.length && apart[j].date <= d) off += apart[j++].v; return off; };
  const s0 = iso(start);
  while (i < txs.length && txs[i].date < s0) bal += dv(txs[i++]);
  const pts = [];
  for (let k = 0; k <= span; k += step) {
    const di = iso(addDays(start, k));
    while (i < txs.length && txs[i].date <= di) bal += dv(txs[i++]);
    pts.push({ date: di, v: bal - offTo(di) });
  }
  const endIso = iso(end);
  if (pts[pts.length - 1].date !== endIso) {
    while (i < txs.length && txs[i].date <= endIso) bal += dv(txs[i++]);
    pts.push({ date: endIso, v: bal - offTo(endIso) });
  }
  return pts;
}

function periodInfo(period, offset) {
  const now = new Date();
  const today = todayIso();
  if (period === 'week') {
    const dow = (now.getDay() + 6) % 7;
    const start = addDays(new Date(now.getFullYear(), now.getMonth(), now.getDate()), -dow + offset * 7);
    const last = addDays(start, 6);
    const yr = last.getFullYear() !== now.getFullYear() ? ' ' + last.getFullYear() : '';
    const title = start.getMonth() === last.getMonth()
      ? `${start.getDate()} – ${last.getDate()} ${MON[last.getMonth()]}${yr}`
      : `${start.getDate()} ${MON[start.getMonth()]} – ${last.getDate()} ${MON[last.getMonth()]}${yr}`;
    const groups = [];
    for (let k = 0; k < 7; k++) {
      const d = addDays(start, k);
      groups.push({ label: DOW[d.getDay()], from: iso(d), to: iso(addDays(d, 1)), full: longDate(iso(d)), cur: iso(d) === today });
    }
    return { from: iso(start), to: iso(addDays(start, 7)), title, groups, chartTitle: 'Day by day' };
  }
  if (period === 'month') {
    const start = new Date(now.getFullYear(), now.getMonth() + offset, 1);
    const groups = [];
    for (let k = 5; k >= 0; k--) {
      const s = new Date(start.getFullYear(), start.getMonth() - k, 1);
      const [from, to] = monthRange(s.getFullYear(), s.getMonth());
      groups.push({ label: MON[s.getMonth()], from, to, full: `${MONTHS[s.getMonth()]} ${s.getFullYear()}`, cur: k === 0 });
    }
    const [from, to] = monthRange(start.getFullYear(), start.getMonth());
    return { from, to, ym: from.slice(0, 7), title: `${MONTHS[start.getMonth()]} ${start.getFullYear()}`, groups, chartTitle: '6 months up to ' + MONTHS[start.getMonth()] };
  }
  const y = now.getFullYear() + offset;
  const groups = [];
  for (let m = 0; m < 12; m++) {
    const [from, to] = monthRange(y, m);
    groups.push({ label: MON[m], from, to, full: `${MONTHS[m]} ${y}`, cur: y === now.getFullYear() && m === now.getMonth() });
  }
  return { from: `${y}-01-01`, to: `${y + 1}-01-01`, title: String(y), groups, chartTitle: 'Month by month', small: true };
}

// Spending by category, or income by person/category. Items carry g/c for the report picture.
function breakdown(type, cur, from, to) {
  const map = new Map();
  for (const t of txBetween(from, to)) {
    if (t.type !== type || t.date < from || t.date >= to || t.loan) continue;
    const c = cat(type, t.category);
    let key, e;
    if (type === 'out') { key = c.id; e = { id: c.id, name: c.name, g: c.g, c: c.c }; }
    else if (grp(t.groupId)) { const g = grp(t.groupId); key = 'g:' + g.id; e = { name: g.name, badge: g, c: g.color }; }
    else {
      const p = (t.person || '').trim();
      if (p) { key = 'p:' + p.toLowerCase(); e = { name: p, letter: true, c: personColor(p) }; }
      else { key = 'c:' + c.id; e = { id: c.id, name: c.name, g: c.g, c: c.c }; }
    }
    const cur0 = map.get(key) || { ...e, v: 0 };
    cur0.v += convT(t, cur);
    map.set(key, cur0);
  }
  // (with no dollar rate, entries in the other currency count as 0: they are left out here instead of making 0/0 = NaN% — audit B4)
  let arr = [...map.values()].filter((r) => r.v > 0).sort((a, b) => b.v - a.v);
  if (arr.length > 7) {
    const rest = arr.slice(6);
    arr = arr.slice(0, 6);
    arr.push({ name: `${rest.length} more`, dots: true, c: '#8E8E93', v: rest.reduce((a, r) => a + r.v, 0) });
  }
  return arr;
}
const brkTile = (r) => (r.dots ? '<span class="ic letter" style="--c:#8E8E93">•••</span>' : r.badge ? grpBadge(r.badge) : r.letter ? letterTile(r.name, r.c) : r.id ? catIc(r) : ic(r.g, r.c));

// ================= Rows =================
function txRow(t, showDate, inAccount) {
  let tile, title, amt;
  const parts = [];
  if (t.type === 'transfer') {
    const a = acc(t.account), b = acc(t.toAccount), exch = t.toCurrency !== t.currency;
    tile = ic('transfer', TRANSFER_C);
    title = a.id === b.id ? `${a.name} · exchange` : `${a.name} → ${b.name}`;
    parts.push(exch ? rateText(t.amount, t.currency, t.toAmount, t.toCurrency) || 'Exchange' : 'Transfer');
    amt = exch
      ? `<div class="row-amt num">${fmt(t.toAmount, t.toCurrency)}<small>for ${fmt(t.amount, t.currency)}</small></div>`
      : t.currency !== UI.cur && somRate()
        ? `<div class="row-amt num neutral">${fmtIn(t.amount, t.currency)}<small>${fmt(t.amount, t.currency)}</small></div>`
        : `<div class="row-amt num neutral">${fmt(t.amount, t.currency)}</div>`;
  } else {
    const c = cat(t.type, t.category);
    const g = t.type === 'in' ? grp(t.groupId) : null;
    tile = g ? grpBadge(g) : window.catIc ? catIc(c) : ""; // 23 Dec: Home can be drawn before the icons file has loaded (slow start)
    title = t.person || (g ? g.name : c.name);
    if (g) parts.push(g.name + (t.forMonth && t.forMonth !== t.date.slice(0, 7) ? ` · for ${ymLabel(t.forMonth, true)}` : ''));
    else if (t.loan) parts.push(LOAN_WORD[t.loan] || c.name);
    else if (t.person) parts.push(c.name);
    if (S.accounts.length > 1 && !inAccount) parts.push(acc(t.account).name);
    const v = t.type === 'in' ? t.amount : -t.amount;
    amt = t.currency !== UI.cur && somRate()
      ? `<div class="row-amt num ${t.type}">${fmtIn(v, t.currency, { sign: true })}<small>${fmt(v, t.currency, { sign: true })}</small></div>`
      : `<div class="row-amt num ${t.type}">${fmt(v, t.currency, { sign: true })}</div>`;
  }
  if (t.note) parts.push(t.note);
  if (t.repeat || t.fromRepeat) parts.push('Monthly');
  if (showDate) parts.push(dayLabel(t.date));
  return `<button class="row ${UI.flashId === t.id ? 'flash' : ''}" data-act="edit-tx" data-id="${t.id}">${tile}
    <div class="row-main"><div class="row-title">${esc(title)}${t.pic ? glyph('image', 'pic-mark') : ''}</div>${parts.length ? `<div class="row-sub">${esc(parts.join(' · '))}</div>` : ''}</div>${amt}</button>`;
}

function accPicker(act, selected) {
  return `<div class="acc-pick">${S.accounts.filter((a) => !a.closed || a.id === selected).map((a) => `<button class="${selected === a.id ? 'on' : ''}" data-act="${act}" data-v="${a.id}">${accIc(a, 'xs')}<span>${esc(a.name)}</span></button>`).join('')}</div>`;
}

function emptyWelcome() {
  return `<section class="card empty">
    <div class="big">${ic('wave', '#FF9500', 'xl')}</div>
    <h3>Welcome to your budget</h3>
    <p>Write down money you receive and money you spend. Totals and charts fill in as you go.</p>
    <button class="btn" data-act="add">Add first entry</button>
    <button class="link" data-act="load-demo">or try it with demo data</button>
    ${Acct.signedIn() ? '' : '<button class="link" data-act="acct-open" data-v="signin" style="display:block;margin:10px auto 0">New phone? Sign in to bring everything back</button>'}
  </section>`;
}

// ================= Overview =================
const heroHtml = (v, cur) => (cur === 'UZS' ? `${fmt(v, cur, { bare: true })}<small>so'm</small>` : fmt(v, cur));

function renderHome() {
  const now = new Date();
  const cur = UI.cur, other = cur === 'UZS' ? 'USD' : 'UZS'; // everything in the chosen currency
  let h = `<header class="lt"><div><div class="eyebrow">${DOW_LONG[now.getDay()]}, ${now.getDate()} ${MONTHS[now.getMonth()]}</div><h1>Overview</h1></div>
    <div class="lt-right"><button class="icon-btn" data-act="settings" aria-label="Settings">${I.settings}</button></div></header>`;

  const prevYm = ymShift(ymNow(), -1);
  const [pf, pt] = ymRange(prevYm);
  if (hasDemo()) {
    h += `<button class="banner demo" data-act="clear-demo">${ic('flask', '#FFCC00', 'sm')}<div><b>You're looking at demo data</b><span class="s">Tap here to remove it when you're ready to start.</span></div></button>`;
  } else if (['UZS', 'USD'].some(goalsShort)) {
    h += `<button class="banner warn" data-act="tab" data-tab="goals">${ic('coins', '#FF9500', 'sm')}<div><b>Your goals hold more than you have</b><span class="s">Some goal money was spent. Tap to fix it.</span></div></button>`;
  } else if (now.getDate() <= 7 && S.settings.reportSeen !== prevYm && S.tx.some((t) => t.date >= pf && t.date < pt)) {
    h += `<button class="banner" data-act="report" data-v="${prevYm}">${ic('report', '#5856D6', 'sm')}<div><b>Your ${MONTHS[parseD(pf).getMonth()]} report is ready</b><span class="s">See how the month went and share it as a picture.</span></div></button>`;
  } else {
    // Every two weeks: one tap sends a backup file to Telegram / Drive (safe even if the phone is lost).
    const lb = S.settings.lastBackup;
    if (S.tx.length >= 10 && (!lb || Date.now() - lb > 14 * 864e5)) {
      h += `<button class="banner" data-act="quick-backup">${ic('download', '#007AFF', 'sm')}<div><b>Time for a backup</b><span class="s">${lb ? 'Your last backup was over 2 weeks ago.' : "You haven't saved a backup yet."} Tap to send one to Telegram or Drive.</span></div></button>`;
    }
  }

  if (!hasAnything()) {
    h += emptyWelcome();
  } else {
    // One total: so'm and dollars added together in the chosen currency, at the dollar rate.
    const rate = somRate(), apart = apartIn(cur), bal = balanceIn(cur) - apart;
    const meta = [];
    // (no rate: the other currency can't be added in — say so, also when only the other currency is used, audit B4)
    if (usesCur(other) && !rate) meta.push(`<button class="link" data-act="settings" style="font-size:13px">Also ${fmt(balance(other), other)} — set the dollar rate in Settings to count it in</button>`);
    else if (usesCur('UZS') && usesCur('USD')) meta.push(`<span><b class="num">${fmt(balance('UZS'), 'UZS')}</b> + <b class="num">${fmt(balance('USD'), 'USD')}</b> · 1 $ = ${fmt(rate, 'UZS', { bare: true })} so'm</span>`);
    else if (usesCur(other) && rate) meta.push(`<span>${fmt(balance(other), other)} · 1 $ = ${fmt(rate, 'UZS', { bare: true })} so'm</span>`);
    const apartGoals = S.goals.filter((g) => g.apart && goalSaved(g) > 0 && (g.currency === cur || rate));
    if (apartGoals.length) meta.push(`<span class="apart-note">${glyph('shield')}Not counted: ${apartGoals.map((g) => esc(g.name)).join(', ')} · <b class="num">${fmt(apart, cur)}</b></span>`);
    // How it's split: money free to spend, and what each goal's envelope holds.
    // 3 Dec 2026 (user, picked option A): like iPhone Storage. One bar, then one row per part: dot, name, amount, %.
    // Biggest on top (Free to spend too, by its amount). Tap a dot to choose that goal's color. No "envelope" word.
    const envs = S.goals.filter((g) => !g.paid && !g.apart && goalSaved(g) > 0 && (g.currency === cur || rate))
      .map((g) => ({ name: g.name, v: conv(goalSaved(g), g.currency, cur), c: goalIcon(g).c, k: 'g:' + g.id }));
    let split = '';
    if (envs.length) {
      const freeV = bal - envs.reduce((a, e) => a + e.v, 0); // below zero: spent more than the free money (shown in red)
      const segs = [{ name: 'Free to spend', v: Math.max(0, freeV), real: freeV, c: 'var(--in)', k: 'in' }, ...envs].sort((a, b) => b.v - a.v);
      const sum = segs.reduce((a, e) => a + e.v, 0) || 1;
      const pctOf = (v) => (v <= 0 ? '0%' : v / sum < 0.01 ? '<1%' : Math.round((v / sum) * 100) + '%');
      split = `<div class="label split-h">How it's split</div>
        <div class="split">${segs.filter((x) => x.v > 0).map((x) => `<i style="flex:${Math.max((x.v / sum) * 100, 2.5).toFixed(2)} 1 0;background:${x.c}"></i>`).join('')}</div>
        <div class="split-leg sl2">${segs.map((x) => `<div><button class="sl-dot" data-act="bc-pick" data-v="${x.k}" aria-label="Color of ${esc(x.name)}" style="--c:${x.c}"></button><span class="sl-n">${esc(x.name)}</span><b class="num"${x.real < 0 ? ' style="color:var(--red,#FF3B30)"' : ''}>${x.real < 0 ? '−' + fmt(-x.real, cur) : fmt(x.v, cur)}</b><small class="sl-p">${x.real < 0 ? '' : pctOf(x.v)}</small></div>`).join('')}</div>
        ${typeof f3TakeBtn === 'function' ? f3TakeBtn() : ''}`;
    }
    h += `<section class="card hero-card">
      <div class="label">Total balance</div>
      <div class="hero num${Math.abs(bal) >= (cur === 'UZS' ? 1e8 : 1e6) ? ' hero-long' : ''}" id="hero" data-v="${bal}">${heroHtml(bal, cur)}</div>
      ${meta.length ? `<div class="hero-meta">${meta.join('')}</div>` : ''}
      ${split}
      <div class="chart" id="bal-chart"></div>
      <div class="seg full sm ranges">${segButtons('range', [['1M', '1 month'], ['3M', '3 months'], ['1Y', '1 year'], ['All', 'All']], UI.range)}</div>
    </section>`;
  }

  // Accounts
  h += `<div class="sec-head"><h2>Accounts</h2>${openAccs().length > 1 ? '<button class="link" data-act="new-transfer">Transfer</button>' : ''}</div>
    <div class="strip">${openAccs().map((a) => {
      // The account's money in the chosen currency; underneath, what's in it in the other currency.
      const main = accBalanceIn(a.id, cur), sec = accBalance(a.id, other);
      return `<button class="card acc-card" data-act="account" data-id="${a.id}">
        ${accIc(a, 'sm')}
        <div class="acc-name">${esc(a.name)}</div>
        <div class="acc-bal num">${fmt(main, cur)}</div>
        <div class="acc-sub num">${sec ? `incl. ${fmt(sec, other)}` : '&nbsp;'}</div>
      </button>`;
    }).join('')}<button class="card acc-card add" data-act="new-account"><span class="icon-btn">${I.plus}</span><div class="acc-name">Add account</div><div class="acc-sub">Card, bank, savings…</div></button></div>`;
  if (!hasAnything()) h += '<p class="hint" style="margin-top:8px">Tip: tap Cash or Card to enter how much money is there right now.</p>';

  // Lessons (groups) this month
  if (S.groups.length) h += groupsHomeCard();

  if (S.tx.length) {
    const [mFrom, mTo] = monthRange(now.getFullYear(), now.getMonth());
    const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const tm = totals(cur, mFrom, mTo), lm = totals(cur, pf, pt), net = tm.in - tm.out;
    h += `<div class="sec-head"><h2>${MONTHS[now.getMonth()]} so far</h2></div>
      <button class="card mon-card" data-act="tab" data-tab="stats">
        <div class="mon3">
          <div><span>Money in</span><b class="num in">${compactU(tm.in, cur)}</b></div>
          <div><span>Money out</span><b class="num">${compactU(tm.out, cur)}</b></div>
          <div><span>Left over</span><b class="num">${net > 0 ? '+' : ''}${compactU(net, cur)}</b></div>
        </div>
        <div class="mon-prev">${MONTHS[prev.getMonth()]}: in ${compactU(lm.in, cur)} · out ${compactU(lm.out, cur)}</div>
      </button>`;
  }

  // Goals
  h += `<div class="sec-head"><h2>Goals</h2>${S.goals.length ? '<button class="link" data-act="tab" data-tab="goals">See all</button>' : ''}</div>`;
  if (S.goals.length) {
    h += `<div class="strip">${[...S.goals].sort(goalSort).map((g) => {
      const st = goalStats(g), gi = goalIcon(g), dc = dispCur(g.currency), short = (v) => compact(conv(v, g.currency, dc), dc);
      return `<button class="card goal-mini" data-act="goal" data-id="${g.id}">
        ${st.open ? `<div class="gm-open">${ic(gi.id, gi.c)}</div>` : ring(st.pct, 46, 5, `<span style="color:${gi.c}">${glyph(gi.id)}</span>`, st.pct >= 100)}
        <div class="gm-name">${esc(g.name)}</div>
        <div class="gm-sub num">${st.open ? `${short(st.saved)} saved` : `${Math.floor(st.pct)}% · ${short(st.covered)} of ${short(g.target)}`}</div>
      </button>`;
    }).join('')}<button class="card goal-mini add" data-act="new-goal"><span class="icon-btn">${I.plus}</span><div class="gm-name">New goal</div></button></div>`;
  } else {
    h += `<button class="banner" data-act="new-goal" style="margin:0">${ic('target', '#FF3B30', 'sm')}<div><b>Save up for something</b><span class="s">Set an amount and a date — the app works out how much to put aside.</span></div></button>`;
  }

  if (S.tx.length) {
    const recent = [...S.tx].sort(sortTx).slice(0, 5);
    h += `<div class="sec-head"><h2>Recent</h2><button class="link" data-act="tab" data-tab="history">See all</button></div>
      <div class="group">${recent.map((t) => txRow(t, true)).join('')}</div>`;
  }
  return h;
}
function afterHome(animate) {
  drawCharts(true);
  const el = $('#hero');
  if (el) {
    const v = Number(el.dataset.v), cur = UI.cur, k = 'home' + cur; // counts up in the currency shown
    const prev = UI.heroShown[k];
    UI.heroShown[k] = v;
    if (prev == null ? animate : prev !== v) countUp(el, prev == null ? 0 : prev, v, (x) => heroHtml(x, cur), prev == null ? 900 : 600);
  }
}
function drawCharts(anim) {
  const b = $('#bal-chart'); if (b) drawBalance(b, anim);
  const c = $('#col-chart'); if (c) drawColumns(c, anim);
}
PAGES.home = { title: 'Overview', render: renderHome, after: afterHome, resize: () => drawCharts(false) };

// ================= History =================
function renderHistory() {
  let h = `<header class="lt"><h1>History</h1></header>
    <div class="seg full seg-lg">${segButtons('hview', [['entries', 'Entries'], ['cal', 'Calendar'], ['groups', 'Groups']], UI.hView)}</div>`;
  if (UI.hView === 'groups') return h + renderGroupsList();
  if (UI.hView === 'cal') return h + `<div class="pager" id="calpg">${UI.calYear != null ? yearBody(UI.calYear) : calBody(UI.calYm, UI.calDay)}</div>`;
  const nFilt = (UI.hType === 'transfer' ? 1 : 0) + (UI.hCur !== 'all' ? 1 : 0) + (UI.hAcc !== 'all' ? 1 : 0) + (UI.hGroup !== 'all' ? 1 : 0); // how many of the hidden filters are on
  const chip = (act, v, label, on, dot) => `<button class="fchip ${on ? 'on' : ''}" data-act="${act}" data-v="${v}">${dot ? `<i style="--c:${dot}"></i>` : ''}${label}</button>`;
  return h + `
    <div class="search" style="margin-top:12px">${glyph('search')}<input id="q" type="search" placeholder="Search names, notes, amounts" value="${esc(UI.q)}" autocomplete="off" enterkeyhint="search"></div>
    <div class="hrow"><div class="seg full">${segButtons('htype', [['all', 'All'], ['in', 'In'], ['out', 'Out']], UI.hType === 'transfer' ? 'all' : UI.hType)}</div><button class="hfbtn ${UI.hFilter ? 'on' : ''}" data-act="hfilter">${glyph('search')}Filter${nFilt ? '<b>' + nFilt + '</b>' : ''}</button></div>
    ${typeof f17FilterMenu === 'function' ? f17FilterMenu(curItems) : ''}
    <div id="hist-list">${histList()}</div>`;
}
function histList() {
  if (!S.tx.length) return emptyWelcome();
  const q = UI.q.trim().toLowerCase().replace(/ /g, ' ');
  const qd = q.replace(/[\s,]/g, '');
  let list = S.tx.filter((t) => (UI.hType === 'all' || t.type === UI.hType)
    && (UI.hCur === 'all' || t.currency === UI.hCur || (t.type === 'transfer' && t.toCurrency === UI.hCur))
    && (UI.hAcc === 'all' || t.account === UI.hAcc || (t.type === 'transfer' && t.toAccount === UI.hAcc))
    && (UI.hGroup === 'all' || t.groupId === UI.hGroup));
  if (q) {
    list = list.filter((t) => {
      const g = grp(t.groupId);
      const names = t.type === 'transfer' ? [acc(t.account).name, acc(t.toAccount).name, 'transfer exchange'] : [cat(t.type, t.category).name, acc(t.account).name, g ? g.name : ''];
      const hay = [t.person, t.note, dayLabel(t.date), ...names].join(' ').toLowerCase();
      return hay.includes(q) || (qd && /^\d+$/.test(qd) && (String(t.amount).includes(qd) || String(t.toAmount || '').includes(qd)));
    });
  }
  if (!list.length) return `<div class="card empty"><div class="big">${ic('search', '#8E8E93', 'xl')}</div><h3>Nothing found</h3><p>Try another word or change the filters.</p></div>`;
  list.sort(sortTx);
  const shown = list.slice(0, UI.hLimit);
  let html = '', i = 0;
  while (i < shown.length) {
    const date = shown[i].date, day = [];
    while (i < shown.length && shown[i].date === date) day.push(shown[i++]);
    // The day's total, both currencies together in the chosen one.
    const nv = day.reduce((a, t) => a + flowIn(t), 0); // (an exchange is not a gain or a loss)
    const net = Math.abs(nv) >= (UI.cur === 'USD' ? 0.005 : 0.5) ? fmt(nv, UI.cur, { sign: true }) : '';
    html += `<div class="day-head"><span>${dayLabel(date)}</span><span class="num">${net}</span></div><div class="group">${day.map((t) => txRow(t, false)).join('')}</div>`;
  }
  if (list.length > shown.length) html += `<div class="actions"><button class="btn soft" data-act="more">Show more (${list.length - shown.length})</button></div>`;
  return html;
}
// ================= History → Calendar =================
// A real calendar for any month, past or future, with two looks (Settings keeps the choice):
// Calendar = plain dates (dots: money out / in, holidays in red); Money = each day tinted by what
// went out that day (the darker, the more). Tap the month name for the whole year; swipe sideways
// for another month (or year); tap a day for its entries. Amounts are in the chosen currency.
const calPick = (ym) => (ym === ymNow() ? todayIso() : null); // a month opens on today, others on nothing
const calMoney = () => S.settings.calMode !== 'cal';
// Days off in Uzbekistan. The two Hayit days follow the moon: their dates are the expected ones.
const HOL_FIXED = { '01-01': 'New Year', '03-08': "Women's Day", '03-21': 'Navruz', '05-09': 'Remembrance Day',
  '09-01': 'Independence Day', '10-01': "Teachers' Day", '12-08': 'Constitution Day' };
const HOL_MOON = { 2024: ['04-10', '06-16'], 2025: ['03-30', '06-06'], 2026: ['03-20', '05-27'], 2027: ['03-10', '05-16'],
  2028: ['02-27', '05-05'], 2029: ['02-15', '04-24'], 2030: ['02-05', '04-13'] };
function holiday(di) {
  const md = di.slice(5), moon = HOL_MOON[di.slice(0, 4)];
  if (HOL_FIXED[md]) return HOL_FIXED[md];
  if (moon && moon[0] === md) return 'Ramadan Hayit';
  if (moon && moon[1] === md) return 'Qurbon Hayit';
  return '';
}
const CAL_MIN = '1990-01', CAL_MAX = '2099-12';
const calChev = '<svg class="gl" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
function calSpent(from, to) {
  const byDay = {};
  for (const x of txBetween(from, to)) {
    if (x.date < from || x.date >= to || x.type === 'transfer' || x.loan) continue;
    const d = byDay[x.date] || (byDay[x.date] = { out: 0, in: false });
    if (x.type === 'out') d.out += convT(x); else d.in = true;
  }
  return byDay;
}
function calBody(ym, sel) {
  const [y, m] = ym.split('-').map(Number);
  const lead = (new Date(y, m - 1, 1).getDay() + 6) % 7, days = new Date(y, m, 0).getDate(), today = todayIso();
  const [from, to] = ymRange(ym), t = totals(UI.cur, from, to), byDay = calSpent(from, to), money = calMoney();
  const max = Math.max(0, ...Object.values(byDay).map((v) => v.out));
  let cells = WK.map((w, i) => `<div class="cal-h${i > 4 ? ' we' : ''}">${w.slice(0, 2)}</div>`).join('') + '<i class="cal-b"></i>'.repeat(lead);
  for (let d = 1; d <= days; d++) {
    const di = `${ym}-${pad2(d)}`, v = byDay[di], hol = holiday(di), we = (lead + d - 1) % 7 > 4;
    let cls = 'cal-d' + (di === sel ? ' sel' : '') + (di === today ? ' today' : '') + (di > today ? ' fut' : '') + (we ? ' we' : '') + (hol ? ' hol' : '');
    if (money) {
      const h = v && v.out && max > 0 ? Math.max(0.14, Math.sqrt(v.out / max)) : 0;
      if (h > 0.6) cls += ' hot';
      cells += `<button class="${cls}" style="--h:${h.toFixed(2)}" data-act="cal-day" data-v="${di}"><b>${d}</b>${v && v.out ? `<small class="num">${compact(v.out, UI.cur)}</small>` : ''}${v && v.in ? '<span class="cal-in"></span>' : ''}</button>`;
    } else {
      cells += `<button class="${cls}" data-act="cal-day" data-v="${di}"><b>${d}</b><span class="cal-dots">${v && v.out ? '<i class="o"></i>' : ''}${v && v.in ? '<i class="g"></i>' : ''}</span></button>`;
    }
  }
  const fade = UI.calFade ? ' cal-fade' : '';
  let h = `<div class="cal-top">
      <button class="cal-title" data-act="cal-year" data-v="${y}" aria-label="See the whole year">${MONTHS[m - 1]} <span>${y}</span>${calChev}</button>
      ${ym !== ymNow() ? '<button class="cal-today" data-act="cal-today">Today</button>' : ''}
      <div class="seg sm cal-mode">${segButtons('cal-mode', [['cal', 'Calendar'], ['money', 'Money']], money ? 'money' : 'cal')}</div>
    </div>
    <div class="cal-sum num">In <b>${compactU(t.in, UI.cur)}</b> · Out <b>${compactU(t.out, UI.cur)}</b></div>
    <div class="cal ${money ? 'money' : 'plain'}${fade}">${cells}</div>
    ${money
      ? '<p class="hint cal-key cal-heat">less <i></i> more spent · swipe for other months</p>'
      : '<p class="hint cal-key"><span><i class="o"></i>spent</span><span><i class="g"></i>money came in</span><span><i class="r"></i>holiday</span></p>'}`;
  if (!sel || !sel.startsWith(ym)) return h + '<p class="hint cal-none">Tap a day to see what happened.</p>';
  const hol = holiday(sel);
  if (hol) h += `<div class="cal-hol">🎉<span><b>${hol}</b> · day off${/Hayit/.test(hol) && Number(sel.slice(0, 4)) > 2026 ? ' (expected date — it can move by a day)' : ''}</span></div>`;
  const list = S.tx.filter((x) => x.date === sel).sort(sortTx);
  if (!list.length) return h + `<div class="day-head"><span>${dayLabel(sel)}</span></div><p class="hint cal-none">Nothing on this day.</p>`;
  const nv = list.reduce((a, x) => a + flowIn(x), 0), net = Math.abs(nv) >= (UI.cur === 'USD' ? 0.005 : 0.5) ? fmt(nv, UI.cur, { sign: true }) : '';
  return h + `<div class="day-head"><span>${dayLabel(sel)}</span><span class="num">${net}</span></div><div class="group">${list.map((x) => txRow(x, false)).join('')}</div>`;
}
// The whole year: twelve small months (today ringed, holidays red, what went out each month); tap one to open it.
function yearBody(y) {
  const today = todayIso(), ty = Number(today.slice(0, 4));
  let h = `<div class="cal-top">
      <span class="yr-title num">${y}</span>
      ${y !== ty ? '<button class="cal-today" data-act="cal-today">Today</button>' : ''}
      <span class="yr-arrows"><button class="icon-btn" data-act="cal-yshift" data-v="-1" aria-label="Previous year" ${y > 1990 ? '' : 'disabled'}>${I.left}</button><button class="icon-btn" data-act="cal-yshift" data-v="1" aria-label="Next year" ${y < 2099 ? '' : 'disabled'}>${I.right}</button></span>
    </div>
    <div class="cal-sum">Tap a month to open it · red = days off</div>
    <div class="yr${UI.calFade ? ' cal-zoom-out' : ''}">`;
  for (let m = 1; m <= 12; m++) {
    const ym = `${y}-${pad2(m)}`, [from, to] = ymRange(ym), out = totals(UI.cur, from, to).out;
    const lead = (new Date(y, m - 1, 1).getDay() + 6) % 7, n = new Date(y, m, 0).getDate();
    let g = '<i></i>'.repeat(lead);
    for (let d = 1; d <= n; d++) { const di = `${ym}-${pad2(d)}`; g += `<b class="${di === today ? 't' : holiday(di) ? 'h' : ''}">${d}</b>`; }
    h += `<button class="yr-m${ym === ymNow() ? ' now' : ''}${ym < ymNow() ? ' past' : ''}" data-act="cal-open" data-v="${ym}"><span class="yr-n">${MON[m - 1]}</span><span class="yr-o num">${out > 0 ? '−' + compact(out, UI.cur) : ''}</span><span class="yr-g">${g}</span></button>`;
  }
  return h + '</div>';
}
function bindCalPager() {
  const yv = UI.calYear != null;
  bindPager($('#calpg'), {
    has: (dir) => (yv ? (dir > 0 ? UI.calYear < 2099 : UI.calYear > 1990) : (dir > 0 ? UI.calYm < CAL_MAX : UI.calYm > CAL_MIN)),
    page: (dir) => { if (yv) return yearBody(UI.calYear + dir); const ym = ymShift(UI.calYm, dir); return calBody(ym, calPick(ym)); },
    go: (dir) => { if (yv) UI.calYear += dir; else { UI.calYm = ymShift(UI.calYm, dir); UI.calDay = calPick(UI.calYm); } render(); },
    skip: (t) => !!t.closest('.seg'),
  });
  UI.calFade = false;
}
function afterHistory() {
  if (UI.hView === 'cal') { bindCalPager(); return; }
  const q = $('#q');
  if (q) q.addEventListener('input', () => { UI.q = q.value; UI.hLimit = HIST_PAGE; $('#hist-list').innerHTML = histList(); watchMore(); });
  watchMore();
}
// The next entries are added under the ones already showing, a few days per frame, so scrolling
// never stops while they appear (the list isn't drawn again from the top).
function moreHistory() {
  const box = $('#hist-list');
  if (!box) return;
  const t = document.createElement('template');
  t.innerHTML = histList();
  const neu = [...t.content.children], old = [...box.children];
  let k = 0;
  while (k < old.length && k < neu.length && old[k].isEqualNode(neu[k])) k++;
  old.slice(k).forEach((n) => n.remove());
  let i = k;
  const step = () => {
    if (!box.isConnected) return;
    box.append(...neu.slice(i, i + 8));
    i += 8;
    if (i < neu.length) requestAnimationFrame(step);
    else watchMore();
  };
  step();
}
// History shows entries a page at a time: the next ones load by themselves as you scroll near the end.
let moreObs = null;
function watchMore() {
  if (moreObs) moreObs.disconnect();
  const b = $('#hist-list [data-act="more"]');
  if (!b || !('IntersectionObserver' in window)) return;
  moreObs = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { moreObs.disconnect(); ACTIONS.more(); } }, { rootMargin: '0px 0px 700px 0px' });
  moreObs.observe(b);
}
PAGES.history = { title: 'History', render: renderHistory, after: afterHistory };

// ================= Stats =================
// One period (week, month or year) at a time. Swipe sideways — or use ‹ › — for the one before or
// after; the period's own title moves with it.
function renderStats() {
  let h = `<header class="lt"><h1>Stats</h1></header>`;
  if (!S.tx.length) {
    return h + `<section class="card empty"><div class="big">${ic('chart', '#AF52DE', 'xl')}</div><h3>Nothing to show yet</h3><p>Charts appear here after you add a few entries.</p><button class="btn" data-act="add">Add entry</button><button class="link" data-act="load-demo">or try it with demo data</button></section>`;
  }
  return h + `<div class="seg full">${segButtons('period', [['week', 'Week'], ['month', 'Month'], ['year', 'Year']], UI.period)}</div>
    <div class="pager" id="pbody">${statsBody(UI.offset)}</div>`;
}
function statsBody(offset) {
  const cur = UI.cur, info = periodInfo(UI.period, offset);
  const t = totals(cur, info.from, info.to);
  const net = t.in - t.out;
  let h = `<div class="period-nav">
      <button class="icon-btn" data-act="shift" data-v="-1" aria-label="Previous">${I.left}</button>
      <div class="pn-title">${info.title}</div>
      <button class="icon-btn" data-act="shift" data-v="1" aria-label="Next" ${offset >= 0 ? 'disabled' : ''}>${I.right}</button>
    </div>
    ${!somRate() && usesCur(OTHER[cur]) ? `<p class="hint"><button class="link" data-act="settings" style="font-size:13px">Entries in ${cur === 'UZS' ? 'dollars' : "so'm"} are not counted here. Set the dollar rate in Settings to count them in.</button></p>` : ''}
    ${info.ym ? `<button class="card report-cta" data-act="report" data-v="${info.ym}">${ic('report', '#5856D6')}<div class="row-main"><b>${MONTHS[parseD(info.from).getMonth()]} report</b><span>Summary, comparison, share as a picture</span></div>${I.chev}</button>` : ''}
    <section class="card">
      <div class="sl-row"><span class="sl-label"><span class="key in"></span>Money in</span><b class="num">${fmt(t.in, cur)}</b></div>
      <div class="sl-row"><span class="sl-label"><span class="key out"></span>Money out</span><b class="num">${fmt(t.out, cur)}</b></div>
      <div class="sl-row total"><span class="sl-label">Left over</span><b class="num">${fmt(net, cur, { sign: true })}</b></div>
      <div class="rate-line">${t.in > 0
        ? (net >= 0 ? `You kept <b>${Math.round((net / t.in) * 100)}%</b> of the money that came in.` : `You spent <b>${fmt(-net, cur)}</b> more than came in.`)
        : (t.out > 0 ? 'No money came in during this period.' : 'No entries in this period.')}</div>
    </section>
    ${spendRing(cur, info)}
    <section class="card">
      <div class="card-title">Money in and out</div>
      <div class="card-sub">${info.chartTitle}</div>
      <div class="legend"><span><i class="key in"></i>Money in</span><span><i class="key out"></i>Money out</span></div>
      <div class="chart" id="col-chart"></div>
    </section>`;
  const arr = breakdown('in', cur, info.from, info.to);
  let body;
  if (!arr.length) body = '<p class="card-sub" style="margin:10px 0 2px">No money came in during this period.</p>';
  else {
    const max = arr[0].v, total = arr.reduce((a, r) => a + r.v, 0);
    body = arr.map((r) => `<div class="brk">${brkTile(r)}<div class="brk-main">
        <div class="brk-top"><span class="n">${esc(r.name)}</span><span class="a num">${fmt(r.v, cur)}</span></div>
        <div class="brk-bar"><i class="in" style="width:${Math.max(1.5, (r.v / max) * 80).toFixed(1)}%"></i><span>${Math.round((r.v / total) * 100)}%</span></div>
      </div></div>`).join('');
  }
  return h + `<section class="card"><div class="card-title">Where the money came from</div>${body}</section>`;
}
// Where the money went: a ring split by category, with the amounts under it. Tap a line for its entries.
function spendRing(cur, info) {
  const arr = breakdown('out', cur, info.from, info.to);
  if (!arr.length) return '<section class="card"><div class="card-title">Where the money went</div><p class="card-sub" style="margin:10px 0 2px">No spending in this period.</p></section>';
  const total = arr.reduce((a, r) => a + r.v, 0), size = 196, sw = 30, r0 = (size - sw) / 2, c = 2 * Math.PI * r0, cx = size / 2;
  let off = 0;
  const arcs = arr.map((r) => {
    const len = (c * r.v) / total, gap = arr.length > 1 ? Math.min(2.5, len / 3) : 0;
    const el = `<circle cx="${cx}" cy="${cx}" r="${r0}" fill="none" stroke="${r.c}" stroke-width="${sw}" stroke-dasharray="${Math.max(0.1, len - gap).toFixed(2)} ${c.toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}" transform="rotate(-90 ${cx} ${cx})"/>`;
    off += len;
    return el;
  }).join('');
  const row = (r) => {
    const inner = `<i style="background:${r.c}"></i><span class="n">${esc(r.name)}</span><b class="num">${fmt(r.v, cur, { bare: cur === 'UZS' })}</b><span class="p num">${Math.round((r.v / total) * 100)}%</span>`;
    return r.id ? `<button class="leg-row" data-act="cat-entries" data-v="${r.id}">${inner}${I.chev}</button>` : `<div class="leg-row">${inner}<span class="chev-sp"></span></div>`;
  };
  return `<section class="card"><div class="card-title">Where the money went</div>
    <div class="donut"><svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="Spending by category">${arcs}</svg><div class="donut-c"><div><b class="num">${compact(total, cur)}</b><span>spent</span></div></div></div>
    <div class="leg">${arr.map(row).join('')}</div></section>`;
}
// The entries of one category in the period on show.
function openCatEntries(id) {
  const cur = UI.cur, info = periodInfo(UI.period, UI.offset), c = cat('out', id);
  const list = S.tx.filter((t) => t.type === 'out' && t.category === id && t.date >= info.from && t.date < info.to).sort(sortTx);
  const sum = list.reduce((a, t) => a + convT(t, cur), 0); // (so'm and $ entries together, in the chosen currency)
  openSheet(sheetHead(esc(c.name), '', '<button data-act="close-sheet">Done</button>') + `<div class="sheet-body">
    <div class="gd-hero">${catIc(c, 'lg')}<div class="gd-name num">${fmt(sum, cur)}</div><div class="gd-amt">${info.title} · ${list.length === 1 ? '1 entry' : list.length + ' entries'}</div></div>
    <div class="group" style="margin-top:16px">${list.map((t) => txRow(t, true)).join('')}</div></div>`, null);
}
function bindStatsPager() {
  const el = $('#pbody');
  if (!el) return;
  const first = S.tx.reduce((m, t) => (t.date < m ? t.date : m), todayIso());
  bindPager(el, {
    has: (dir) => (dir > 0 ? UI.offset < 0 : first < periodInfo(UI.period, UI.offset).from),
    page: (dir) => statsBody(UI.offset + dir),
    mount: (p, dir) => { const c = $('.chart', p); if (c) drawColumns(c, false, UI.offset + dir); },
    go: (dir) => { UI.offset += dir; render(); },
    skip: (t) => !!t.closest('.chart'), // sliding along a chart shows its numbers instead
  });
}
PAGES.stats = { title: 'Stats', render: renderStats, after: () => { drawCharts(!quietDraw); bindStatsPager(); }, resize: () => drawCharts(false) };

// ================= Goals =================
function renderGoals() {
  let h = `<header class="lt"><h1>Goals</h1><div class="lt-right"><button class="icon-btn solid" data-act="new-goal" aria-label="New goal">${I.plus}</button></div></header>`;
  if (!S.goals.length) {
    return h + `<section class="card empty"><div class="big">${ic('target', '#FF3B30', 'xl')}</div><h3>No goals yet</h3><p>Choose something to save for, the amount and the date. The app tells you how much to put aside each month to get there.</p><button class="btn" data-act="new-goal">Create a goal</button></section>`;
  }
  h += allocCard();
  h += '<div class="stack" style="margin-top:12px">';
  for (const g of [...S.goals].sort(goalSort)) {
    const st = goalStats(g), gi = goalIcon(g);
    h += `<button class="card goal-card${st.paused ? ' paused' : ''}" data-act="goal" data-id="${g.id}">
      <div class="gc-top">
        ${ic(gi.id, gi.c)}
        <div class="row-main"><div class="gc-name">${esc(g.name)}</div><div class="gc-date">${st.open ? 'No set amount — just saving' : `by ${medDate(g.deadline)} · ${daysLeftText(st.daysLeft)}`}${g.apart ? ' · not in total' : ''}</div></div>
        <span class="chip ${st.status[0]}">${st.status[1]}</span>
      </div>
      ${goalBar(g, st)}
      <div class="gc-pace">${glyph(st.paused ? 'clock' : st.open ? 'coins' : 'calendar')}<span>${st.pace}${st.open && !st.paused && g.auto > 0 ? ` · gets ${g.auto}% of money in` : ''}</span></div>
    </button>`;
  }
  return h + '</div>';
}
PAGES.goals = { title: 'Goals', render: renderGoals };

// ================= Charts =================
function bindScrub(el, locate) {
  const svg = el.querySelector('svg'), tip = el.querySelector('.tip');
  let hideT;
  const show = (e) => {
    const r = svg.getBoundingClientRect();
    const p = locate(e.clientX - r.left);
    if (!p) return;
    clearTimeout(hideT);
    tip.innerHTML = p.html;
    tip.classList.add('show');
    const tw = tip.offsetWidth;
    tip.style.left = clamp(p.x - tw / 2, 0, r.width - tw) + 'px';
  };
  const hide = (delay) => {
    clearTimeout(hideT);
    hideT = setTimeout(() => { tip.classList.remove('show'); locate(null); }, delay);
  };
  svg.addEventListener('pointerdown', show);
  svg.addEventListener('pointermove', show);
  svg.addEventListener('pointerup', (e) => hide(e.pointerType === 'mouse' ? 0 : 1600));
  svg.addEventListener('pointercancel', () => hide(0));
  svg.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') hide(0); });
}

function drawBalance(el, anim) {
  const cur = UI.cur; // Home's total: both currencies together, in the chosen one
  const pts = balanceSeries('ALL', UI.range);
  const W = Math.max(240, el.clientWidth), H = 160, padT = 12, padB = 22, padL = 4, padR = 48;
  const vals = pts.map((p) => p.v);
  const { lo, hi, ticks } = niceScale(Math.min(0, ...vals), Math.max(0, ...vals), 3);
  const pw = W - padL - padR, ph = H - padT - padB, last = pts.length - 1;
  const x = (i) => padL + (last ? (i / last) * pw : pw);
  const y = (v) => padT + ph * (1 - (v - lo) / (hi - lo));
  let s = '';
  for (const t of ticks) {
    const yy = y(t).toFixed(1);
    s += `<line x1="${padL}" x2="${W - padR + 4}" y1="${yy}" y2="${yy}" stroke="var(${t === 0 ? '--axis' : '--grid'})" stroke-width="1"/>`;
    s += `<text x="${W - padR + 9}" y="${yy}" dy=".35em">${t === 0 ? '0' : compact(t, cur)}</text>`;
  }
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join('');
  const area = `${line}L${x(last).toFixed(1)},${y(0).toFixed(1)}L${x(0).toFixed(1)},${y(0).toFixed(1)}Z`;
  const short = (d0) => { const d = parseD(d0); return UI.range === '1M' || UI.range === '3M' ? `${d.getDate()} ${MON[d.getMonth()]}` : `${MON[d.getMonth()]} ’${String(d.getFullYear()).slice(2)}`; };
  for (const [i, anchor] of [[0, 'start'], [Math.round(last / 2), 'middle'], [last, 'end']]) s += `<text x="${x(i).toFixed(1)}" y="${H - 5}" text-anchor="${anchor}">${short(pts[i].date)}</text>`;
  const a = anim && !reduceMotion() ? ' anim' : '';
  el.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Balance over time">
    ${s}
    <path class="area${a}" d="${area}" fill="var(--accent)" fill-opacity=".1"/>
    <path class="line${a}" d="${line}" pathLength="1" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
    <circle class="end-dot${a}" cx="${x(last).toFixed(1)}" cy="${y(pts[last].v).toFixed(1)}" r="4" fill="var(--accent)" stroke="var(--card)" stroke-width="2"/>
    <g class="hover" style="display:none"><line class="hl" y1="${padT}" y2="${H - padB}" stroke="var(--text-3)" stroke-width="1"/><circle class="hd" r="5" fill="var(--accent)" stroke="var(--card)" stroke-width="2"/></g>
    <rect x="0" y="0" width="${W}" height="${H}" fill="transparent"/>
  </svg><div class="tip"></div>`;
  const g = el.querySelector('.hover'), hl = el.querySelector('.hl'), hd = el.querySelector('.hd');
  bindScrub(el, (px) => {
    if (px === null) { g.style.display = 'none'; return null; }
    const i = clamp(Math.round(((px - padL) / pw) * last), 0, last);
    const cx = x(i), cy = y(pts[i].v);
    g.style.display = '';
    hl.setAttribute('x1', cx); hl.setAttribute('x2', cx);
    hd.setAttribute('cx', cx); hd.setAttribute('cy', cy);
    return { x: cx, html: `<div class="t-date">${longDate(pts[i].date)}</div><div class="t-row"><span class="key line"></span>${fmt(pts[i].v, cur)}</div>` };
  });
}

function colPath(x, w, top, base, fill, i, anim) {
  let h = base - top;
  if (h <= 0) return '';
  if (h < 2) { h = 2; top = base - 2; }
  const r = Math.min(4, w / 2, h);
  return `<path class="bar${anim}" style="--i:${i}" d="M${x.toFixed(1)},${base.toFixed(1)}V${(top + r).toFixed(1)}A${r},${r} 0 0 1 ${(x + r).toFixed(1)},${top.toFixed(1)}H${(x + w - r).toFixed(1)}A${r},${r} 0 0 1 ${(x + w).toFixed(1)},${(top + r).toFixed(1)}V${base.toFixed(1)}Z" fill="${fill}"/>`;
}

function drawColumns(el, anim, offset = UI.offset) {
  const cur = UI.cur, info = periodInfo(UI.period, offset);
  const groups = info.groups.map((g) => ({ ...g, ...totals(cur, g.from, g.to) }));
  const W = Math.max(240, el.clientWidth), H = 190, padT = 12, padB = 24, padL = 2, padR = 44;
  const maxV = Math.max(0, ...groups.flatMap((g) => [g.in, g.out]));
  const { hi, ticks } = niceScale(0, maxV || 1, 3);
  const pw = W - padL - padR, ph = H - padT - padB;
  const band = pw / groups.length;
  const bw = clamp((band * 0.66 - 2) / 2, 3, 18);
  const y = (v) => padT + ph * (1 - v / hi);
  const base = y(0);
  const a = anim && !reduceMotion() ? ' anim' : '';
  let s = `<rect class="band-hl" y="${padT - 4}" width="${band.toFixed(1)}" height="${(ph + 24).toFixed(1)}" rx="8" fill="var(--fill)" style="display:none"/>`;
  for (const t of ticks) {
    const yy = y(t).toFixed(1);
    s += `<line x1="${padL}" x2="${W - padR + 4}" y1="${yy}" y2="${yy}" stroke="var(${t === 0 ? '--axis' : '--grid'})" stroke-width="1"/>`;
    s += `<text x="${W - padR + 9}" y="${yy}" dy=".35em">${maxV ? (t === 0 ? '0' : compact(t, cur)) : ''}</text>`;
  }
  groups.forEach((g, i) => {
    const cx = padL + band * i + band / 2;
    s += colPath(cx - 1 - bw, bw, y(g.in), base, 'var(--in)', i, a);
    s += colPath(cx + 1, bw, y(g.out), base, 'var(--out)', i, a);
    s += `<text x="${cx.toFixed(1)}" y="${H - 6}" text-anchor="middle" class="${g.cur ? 'cur' : ''}" ${info.small ? 'style="font-size:10px"' : ''}>${g.label}</text>`;
  });
  el.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Money in and out">${s}<rect x="0" y="0" width="${W}" height="${H}" fill="transparent"/></svg><div class="tip"></div>`;
  const hlr = el.querySelector('.band-hl');
  bindScrub(el, (px) => {
    if (px === null) { hlr.style.display = 'none'; return null; }
    const i = clamp(Math.floor((px - padL) / band), 0, groups.length - 1);
    const g = groups[i];
    hlr.setAttribute('x', (padL + band * i).toFixed(1));
    hlr.style.display = '';
    return {
      x: padL + band * i + band / 2,
      html: `<div class="t-date">${g.full}</div><div class="t-row"><span class="key in"></span>In ${fmt(g.in, cur)}</div><div class="t-row"><span class="key out"></span>Out ${fmt(g.out, cur)}</div>`,
    };
  });
}

// ================= Entry form =================
let draft = null;
let syncTx = () => {};
function openTx(id, preset = {}) {
  const t = id ? S.tx.find((x) => x.id === id) || (S.records || []).find((x) => x.id === id) : null;
  if (t) draft = { ...t };
  else {
    const type = preset.type || UI.lastType;
    const last = type !== 'transfer' && UI.lastAcc[type];
    const from = preset.account || (last && isOpenAcc(last) ? last : openAccs()[0].id);
    const to = (openAccs().find((a) => a.id !== from) || openAccs()[0]).id;
    const cur = preset.currency || UI.cur;
    draft = {
      id: null, type, amount: preset.amount || 0, currency: cur, account: from, toAccount: preset.toAccount || to, toAmount: 0, toCurrency: preset.toCurrency || cur, // 5 Nov: an exchange inside one account (js/split.js)
      person: preset.person || '', category: preset.category || null, date: /^\d{4}-\d\d-\d\d$/.test(preset.date || '') && preset.date <= todayIso() ? preset.date : todayIso(), note: preset.note || '',
      goalSpend: preset.goalSpend || null, goalLast: !!preset.goalLast, from: preset.from || ['free'], pic: preset.pic || null,
      groupId: preset.groupId || null, studentId: preset.studentId || null, forMonth: preset.forMonth || null,
    };
  }
  draft.from = Array.isArray(draft.from) && draft.from.length ? [...draft.from] : ['free'];
  if (!S.accounts.some((a) => a.id === draft.account)) draft.account = openAccs()[0].id;
  if (!draft.toCurrency) draft.toCurrency = draft.currency;
  if (!draft.toAccount) draft.toAccount = (openAccs().find((a) => a.id !== draft.account) || openAccs()[0]).id;
  draft.back = preset.back || null;
  BR.fromDraft(draft, preset);
  const tpl = repeatTemplate(draft);
  draft.repeatOn = !!(tpl && tpl.repeat);
  openSheet(txHtml(), mountTx);
}
function reopenTx() { openSheet(txHtml(), mountTx); }
// An entry other things point to keeps its type (audit B5): a Teacher payment, a student fee or record, an entry a goal
// line belongs to, or a monthly one — turning it into another type would leave those links pointing at the wrong thing.
const typeLocked = (d) => !!d.id && !!(d.tpid || d.groupId || d.studentId || d.record || d.lesson || d.repeat || d.fromRepeat
  || S.goals.some((g) => g.contribs.some((c) => c.txId === d.id || c.auto === d.id || c.spent === d.id || c.left === d.id)));
function draftOk(d) {
  if (d.type === 'in' && d.lesson && BR.on()) return BR.ok(d);
  if (!(d.amount > 0)) return false;
  if (d.type === 'out') { const p = takePlan(d); return !(p && p.blocked); }
  if (d.type !== 'transfer') return true;
  if (d.toCurrency !== d.currency) return d.toAmount > 0;
  return d.account !== d.toAccount;
}
function monthChoices(d) {
  const base = d.date.slice(0, 7);
  const list = [ymShift(base, -1), base, ymShift(base, 1)];
  if (d.forMonth && !list.includes(d.forMonth)) list[0] = d.forMonth;
  return list.map((m) => [m, ymLabel(m, true)]);
}
// ---- 14 Dec (user): the new-entry page is short. On top: amount, the categories you use most, account, "Comes out of";
// everything else folds under More. "All" opens its own page with every category. ----
// categories you used most in the last 4 months first (ties keep your own order)
function catsByUse(type) {
  const since = iso(addDays(new Date(), -120)), n = {};
  for (const t of S.tx) if (t.type === type && t.date >= since && t.category) n[t.category] = (n[t.category] || 0) + 1;
  return S.cats[type].map((c, i) => ({ c, i })).sort((a, b) => (n[b.c.id] || 0) - (n[a.c.id] || 0) || a.i - b.i).map((x) => x.c);
}
const catBtn = (d, c, act = 'pick-cat') => `<button class="cat ${d.category === c.id ? 'on' : ''}" data-act="${act}" data-v="${c.id}">${catIc(c, 'lg')}<span>${esc(c.name)}</span></button>`;
const catNew = `<button class="cat add" data-act="new-cat-inline"><span class="ic lg cat-new">${glyph('plus')}</span><span>New</span></button>`;
// on the entry page: the 7 you use most + "All"; the chosen one is always in view
function evCats(d) {
  const list = catsByUse(d.type), head = list.length <= 8 ? '<div class="form-label cats-h">Category<button class="cats-edit" data-act="edit-cats-inline">Edit</button></div>' : '<div class="form-label">Category</div>'; // with few categories there is no All page, so Edit stays here
  if (list.length <= 8) return head + `<div class="cats">${list.map((c) => catBtn(d, c)).join('')}${list.length < 8 ? catNew : ''}</div>`;
  let shown = list.slice(0, 7);
  const sel = list.find((c) => c.id === d.category);
  if (sel && !shown.includes(sel)) shown = [...shown.slice(0, 6), sel];
  return head + `<div class="cats">${shown.map((c) => catBtn(d, c)).join('')}<button class="cat add" data-act="ev-allcats"><span class="ic lg cat-new"><svg class="gl" viewBox="0 0 24 24" aria-hidden="true"><circle cx="6" cy="12" r="2" fill="currentColor"/><circle cx="12" cy="12" r="2" fill="currentColor"/><circle cx="18" cy="12" r="2" fill="currentColor"/></svg></span><span>All ${list.length}</span></button></div>`;
}
// the "All" page: every category in your own order, plus New and Edit; a tap picks it and goes back to the entry
function catsPageHtml() {
  const d = draft;
  return sheetHead('Category', '<button data-act="ev-cats-back">Back</button>', '<button data-act="edit-cats-inline">Edit</button>') + `
  <div class="sheet-body"><div class="cats ev-allpage">${S.cats[d.type].map((c) => catBtn(d, c, 'ev-cat-pick')).join('')}${catNew}</div>
  <p class="hint" style="text-align:center">The ones you use most are shown on the entry page.</p></div>`;
}
// what is filled in under More, in one short line
function moreSum(d) {
  const p = [];
  if (d.person) p.push(d.person);
  if (d.loan) p.push(LOAN_WORD[d.loan]);
  if (d.groupId && grp(d.groupId)) p.push(grp(d.groupId).name);
  if (d.date !== todayIso()) p.push(dayLabel(d.date));
  if (d.note) p.push(d.note);
  if (d.repeatOn) p.push('Every month');
  if (d.pic) p.push('Screenshot');
  return p.length ? p.join(' · ') : d.type === 'transfer' ? 'Date, note' : d.type === 'in' ? 'Who gave it, date, note, every month, screenshot' : 'Paid to, date, note, every month, screenshot';
}
const hasMore = (d) => !!(d.person || d.loan || d.note || d.pic || d.repeatOn || d.date !== todayIso() || d.tpid);
function txHtml() {
  const d = draft, editing = !!d.id, isIn = d.type === 'in', isTr = d.type === 'transfer';
  const ok = draftOk(d);
  const exch = d.toCurrency !== d.currency;
  const title = editing ? (isTr ? 'Edit transfer' : 'Edit entry') : isTr ? 'New transfer' : 'New entry';
  let body = '', top = '', more = '';
  if (!isTr) {
    const g = isIn ? grp(d.groupId) : null;
    let who;
    if (isIn && BR.on()) who = BR.who(d); // student fees: pick the student, the months, a brother or sister (bridge.js)
    if (isIn && BR.on() && d.lesson) { /* done above */ } else if (d.tpid) { // marked in the Teacher app: who and which month belong to it
      who = `<div class="form-label">Student fee</div><div class="card br-from"><b>${esc(d.person || '')} · ${esc(g ? g.name : '')} · ${esc(ymLabel(d.forMonth || d.date.slice(0, 7)))}</b>
        <p class="hint" style="margin:4px 0 0">Marked in the Teacher app. To change the student, the month or whether it was paid, change it there. Here you can change cash or card, the date and the note.</p></div>`;
    } else if (g) {
      who = `<div class="form-label">Student</div>
        <div class="group"><label class="field"><input id="person" style="text-align:left" placeholder="Student's name" value="${esc(d.person)}" autocomplete="off" enterkeyhint="done"></label></div>
        ${g.students.length ? `<div class="quick">${g.students.map((s) => `<button data-act="pick-student" data-id="${s.id}" class="${d.studentId === s.id ? 'on' : ''}">${esc(s.name)}</button>`).join('')}</div>` : '<p class="hint">Add students to this group to pick them with one tap.</p>'}
        <div class="form-label">Pays for</div>
        <div class="seg full">${segButtons('pick-month', monthChoices(d), d.forMonth || d.date.slice(0, 7))}</div>`;
    } else {
      const people = topPeople(d.type);
      who = (isIn && BR.on() ? who : '') + `<div class="form-label">${isIn ? 'Who gave it' : 'Paid to'}</div>
        <div class="group"><label class="field"><input id="person" style="text-align:left" placeholder="${isIn ? 'e.g. Mom, Employer' : 'e.g. Supermarket, Taxi (optional)'}" value="${esc(d.person)}" autocomplete="off" enterkeyhint="done"></label></div>
        ${people.length ? `<div class="quick">${people.map((p) => `<button data-act="pick-person" data-v="${esc(p)}" class="${p === d.person ? 'on' : ''}">${esc(p)}</button>`).join('')}</div>` : ''}`;
      if (!d.groupId && !d.tpid) who += loanRow(d); // 11 Nov: lent / borrowed (js/loans.js)
    }
    // 14 Dec (user: "the entry page is too long and not quick"): on top only amount, category and account; the rest folds under More
    top = evCats(d) + `<div class="form-label">${isIn ? 'Money went to' : 'Paid from'}</div>
    ${accPicker('pick-acc', d.account)}`;
    more = `${isIn && S.groups.length && !BR.on() ? `<div class="form-label">Group</div>
      <div class="grp-pick"><button class="${!d.groupId ? 'on' : ''}" data-act="pick-group" data-v="">No group</button>${S.groups.map((x) => `<button class="${d.groupId === x.id ? 'on' : ''}" data-act="pick-group" data-v="${x.id}" style="--c:${x.color}"><i></i>${esc(x.name)}</button>`).join('')}</div>` : ''}
    ${who}`;
  } else {
    body = `
    <div class="form-label">From</div>
    ${accPicker('pick-from', d.account)}
    <div class="form-label">To</div>
    ${accPicker('pick-to', d.toAccount)}
    <p class="hint" id="tr-hint"></p>
    <div class="form-label">Currency</div>
    <div class="seg full">${segButtons('tx-exch', [['same', `Stays in ${unit(d.currency)}`], ['other', `Exchanged to ${unit(OTHER[d.currency])}`]], exch ? 'other' : 'same')}</div>
    ${exch ? `<div class="group plain" style="margin-top:10px"><label class="row field"><span>You got</span><input id="to-amt" inputmode="decimal" placeholder="0" value="${shownAmount(d.toAmount, d.toCurrency)}" autocomplete="off" enterkeyhint="done"><span class="muted" style="min-width:0">${unit(d.toCurrency)}</span></label></div><p class="hint" id="rate-hint"></p>` : ''}`;
  }
  if (d.more == null) d.more = !!editing && hasMore(d);
  return sheetHead(title, '<button data-act="tx-cancel">Cancel</button>', `<button data-act="save-tx" ${ok ? '' : 'disabled'}>Save</button>`) + `
  <div class="sheet-body">
    ${d.goalSpend && goalById(d.goalSpend) && !editing ? `<div class="blk-warn good" style="margin:0 0 12px">${glyph('receipt')}<div style="flex:1"><b>Paying for “${esc(goalById(d.goalSpend).name)}”</b><span>The expense is recorded and taken from the envelope (${fmt(goalSaved(goalById(d.goalSpend)), goalById(d.goalSpend).currency)} in it). Pay all of it, or just a part.</span>
      <div class="gl-last"><span>This payment finishes the goal</span><label class="switch"><input type="checkbox" id="tx-goal-last" ${d.goalLast ? 'checked' : ''} aria-label="This payment finishes the goal"><i></i></label></div></div></div>` : ''}
    <div class="seg full">${segButtons('tx-type', [['in', 'Money in'], ['out', 'Money out'], ['transfer', 'Transfer']].filter(([v]) => !typeLocked(d) || v === d.type), d.type)}</div>
    ${typeLocked(d) ? '<p class="hint">Linked to the Teacher app, a goal or a monthly entry, so the type stays. To change it, delete this entry and add a new one.</p>' : ''}
    <div class="amount-box">
      <input class="amount-input num" id="amt" inputmode="decimal" placeholder="0" value="${shownAmount(d.amount, d.currency)}" autocomplete="off" enterkeyhint="done" aria-label="Amount" ${d.lesson && d.lines && d.lines.length > 1 ? 'readonly' : ''}>
      <div class="cur-pill"><div class="seg sm">${segButtons('tx-cur', curItems, d.currency)}</div></div>
    </div>
    ${top}${body}
    ${d.type === 'out' && !d.goalSpend ? takeRow(d) : ''}
    <button class="ev-more-row" data-act="ev-more" aria-expanded="${d.more ? 'true' : 'false'}"><span class="ev-more-t"><b>More</b><small id="ev-more-sum">${esc(moreSum(d))}</small></span><span class="ev-more-chev"><svg class="gl" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></span></button>
    <div class="ev-more" id="ev-more" ${d.more ? '' : 'hidden'}>
    ${!editing && d.type === 'out' && !d.goalSpend ? againRow(d) : ''}
    ${more}
    ${d.type === 'in' && (splitGoals().length || (editing && S.goals.some((g) => g.contribs.some((c) => c.auto === d.id)))) ? splitBox(d) : ''}
    <div class="form-label">Details</div>
    <div class="group plain">
      <label class="row field"><span>Date</span><input type="date" id="date" value="${d.date}" max="${todayIso()}"></label>
      <label class="row field"><span>Note</span><input id="note" placeholder="Optional" value="${esc(d.note)}" autocomplete="off" enterkeyhint="done"></label>
      ${canRepeat(d) ? `<div class="row field"><span style="flex:1">Every month</span><label class="switch"><input type="checkbox" id="tx-repeat" ${d.repeatOn ? 'checked' : ''} aria-label="Add this every month"><i></i></label></div>` : ''}
      ${picRow(d)}
    </div>
    ${canRepeat(d) && d.repeatOn ? `<p class="hint">${d.fromRepeat ? 'Added automatically each month. Switch off to stop.' : `Added again on the ${ordinal(Number(d.date.slice(8)))} of every month.`}</p>` : ''}
    </div>
    <div class="actions">
      <button class="btn ${isTr ? '' : isIn ? 'go-in' : 'go-out'}" data-act="save-tx" ${ok ? '' : 'disabled'}>${editing ? 'Save changes' : isTr ? 'Save transfer' : isIn ? 'Add money in' : 'Add money out'}</button>
      ${editing ? `<button class="btn danger" data-act="del-tx">Delete ${isTr ? 'transfer' : 'entry'}</button>` : ''}
    </div>
  </div>`;
}
// Things you pay for again and again (same name and category, at least twice in the last 4 months),
// most frequent first: one tap fills in the amount, category, name and account.
function againList() {
  const since = iso(addDays(new Date(), -120)), map = new Map();
  for (const t of S.tx) {
    if (t.type !== 'out' || t.date < since || t.demo) continue;
    const name = (t.person || '').trim() || (t.note || '').trim();
    if (!name) continue;
    const k = name.toLowerCase() + '|' + t.category, e = map.get(k) || { n: 0, last: null };
    e.n++;
    if (!e.last || cmpDate(t, e.last) > 0 || (t.date === e.last.date && (t.createdAt || 0) > (e.last.createdAt || 0))) e.last = t;
    map.set(k, e);
  }
  return [...map.values()].filter((e) => e.n >= 2).sort((a, b) => b.n - a.n || cmpDate(b.last, a.last)).slice(0, 6).map((e) => e.last);
}
function againRow(d) {
  const list = againList();
  if (!list.length) return '';
  return `<div class="form-label">Again?</div><div class="quick again">${list.map((t) => {
    const on = d.amount === t.amount && d.category === t.category && (d.person || '') === (t.person || '');
    return `<button data-act="again" data-id="${t.id}" class="${on ? 'on' : ''}"><b>${esc((t.person || t.note).trim())} · ${fmt(t.amount, t.currency, { bare: t.currency === 'UZS' })}</b><small>${esc(cat('out', t.category).name)} · ${esc(acc(t.account).name)}</small></button>`;
  }).join('')}</div>`;
}
function mountTx(sh) {
  const amt = $('#amt', sh);
  syncTx = () => {
    const ok = draftOk(draft);
    sh.querySelectorAll('[data-act="save-tx"]').forEach((b) => { b.disabled = !ok; });
    const th = $('#tr-hint', sh);
    if (th) th.textContent = draft.type === 'transfer' && draft.account === draft.toAccount && draft.toCurrency === draft.currency ? 'Pick two different accounts — or choose “Exchanged” to change currency inside one account.' : '';
    const rh = $('#rate-hint', sh);
    if (rh) rh.textContent = exchHint(draft);
    syncSplitBox(sh);
    syncTake(sh);
    if (draft.lesson && BR.on()) BR.refresh(sh);
  };
  BR.mount(sh);
  amt.addEventListener('input', () => {
    const r = typedAmount(amt.value, draft.currency); amt.value = r.shown; draft.amount = r.value;
    if (draft.toAuto) { fillToAmount(); const ta = $('#to-amt', sh); if (ta) ta.value = shownAmount(draft.toAmount, draft.toCurrency); }
    syncTx();
  });
  const person = $('#person', sh);
  if (person) person.addEventListener('input', () => {
    draft.person = person.value;
    const g = draft.type === 'in' ? grp(draft.groupId) : null;
    if (g) {
      const s = g.students.find((x) => x.name.toLowerCase() === person.value.trim().toLowerCase());
      draft.studentId = s ? s.id : null;
      sh.querySelectorAll('.quick button').forEach((b) => b.classList.toggle('on', b.dataset.id === draft.studentId));
    } else sh.querySelectorAll('.quick button').forEach((b) => b.classList.toggle('on', b.dataset.v === draft.person));
  });
  const toAmt = $('#to-amt', sh);
  if (toAmt) toAmt.addEventListener('input', () => { const r = typedAmount(toAmt.value, draft.toCurrency); toAmt.value = r.shown; draft.toAmount = r.value; draft.toAuto = false; syncTx(); });
  $('#date', sh).addEventListener('change', (e) => {
    let v = e.target.value || todayIso();
    if (v > todayIso()) { v = todayIso(); e.target.value = v; toast('The date can’t be after today'); } // (a typo year like 2062 would count at once and stretch the chart — audit B11)
    draft.date = v;
    if (draft.repeatOn) refreshSheet(txHtml(), mountTx);
  });
  $('#note', sh).addEventListener('input', (e) => { draft.note = e.target.value; });
  const rep = $('#tx-repeat', sh);
  if (rep) rep.addEventListener('change', () => { draft.repeatOn = rep.checked; refreshSheet(txHtml(), mountTx); });
  const sp = $('#tx-split', sh);
  if (sp) sp.addEventListener('change', () => { draft.noSplit = !sp.checked; syncSplitBox(sh); });
  const gl = $('#tx-goal-last', sh);
  if (gl) gl.addEventListener('change', () => { draft.goalLast = gl.checked; });
  blurOnEnter(sh);
  syncTx();
  picFill(sh);
  // 14 Dec (user): the keyboard opens only when you tap the amount, never by itself
}
// An exchange: what you get at the bank rate (only while "You got" was not typed by hand).
function fillToAmount() {
  if (!draft.toAuto || draft.toCurrency === draft.currency) return;
  draft.toAmount = somRate() && draft.amount > 0 ? roundCur(conv(draft.amount, draft.currency, draft.toCurrency), draft.toCurrency) : 0;
}
// "1 $ = …" under the amounts, with a warning when it is far (over 10%) from the bank rate — usually a typo.
function exchHint(d) {
  const t = rateText(d.amount, d.currency, d.toAmount, d.toCurrency), r = somRate();
  const usd = d.currency === 'USD' ? d.amount : d.toAmount, uzs = d.currency === 'UZS' ? d.amount : d.toAmount;
  const off = t && r && usd > 0 && Math.abs(uzs / usd - r) / r > 0.1;
  return t + (off ? ` · the bank rate is ${fmt(r, 'UZS')}: check the amounts` : '');
}
function txDone() { if (draft && draft.back) draft.back(); else closeSheet(); }
function saveTx() {
  const d = draft;
  if (!draftOk(d)) return;
  if (d.type === 'in' && d.lesson && BR.on()) return BR.save(); // student fee: one entry per child, with the months it pays for
  const was = d.id ? S.tx.find((t) => t.id === d.id) : null;
  const base = { id: d.id || uid(), type: d.type, amount: roundCur(d.amount, d.currency), currency: d.currency, account: d.account, date: d.date && d.date <= todayIso() ? d.date : todayIso(), note: (d.note || '').trim(), createdAt: d.createdAt || Date.now() };
  { const was = d.id && S.tx.find((t) => t.id === d.id); if (was && was.rate > 0) base.rate = was.rate; } // 11 Nov: an edited entry keeps the dollar rate of its day (see convT)
  let rec;
  if (d.type === 'transfer') {
    const exch = d.toCurrency !== d.currency;
    rec = { ...base, toAccount: d.toAccount, toCurrency: d.toCurrency, toAmount: exch ? roundCur(d.toAmount, d.toCurrency) : base.amount };
  } else {
    rec = { ...base, person: (d.person || '').trim(), category: d.category || OTHER_CAT[d.type] };
    if (d.type === 'in' && grp(d.groupId)) {
      rec.groupId = d.groupId;
      rec.forMonth = d.forMonth || rec.date.slice(0, 7);
      if (d.studentId && grp(d.groupId).students.some((s) => s.id === d.studentId)) rec.studentId = d.studentId;
    }
    if (d.loan && !rec.groupId && LOAN_KINDS[d.type].includes(d.loan)) { rec.loan = d.loan; if (rec.type === 'in') rec.noSplit = true; } // lent / borrowed: never shared out to goals
    UI.lastType = d.type;
    UI.lastAcc[d.type] = d.account;
  }
  if (was && was.tpid) { // a payment from the Teacher app keeps its link, its student and its month (only cash or card, date and note change here)
    Object.assign(rec, { tpid: was.tpid, groupId: was.groupId, studentId: was.studentId, forMonth: was.forMonth, person: was.person, alloc: [{ m: was.forMonth, amount: rec.amount }] });
    if (!rec.groupId) delete rec.groupId; if (!rec.studentId) delete rec.studentId;
  }
  if (d.demo) rec.demo = true;
  if (d.pic) rec.pic = d.pic; // a screenshot kept with the entry (pics.js)
  if (rec.type === 'in' && d.noSplit) rec.noSplit = true;
  if (rec.type === 'out' && !d.goalSpend && d.from && !(d.from.length === 1 && d.from[0] === 'free')) rec.from = [...d.from];
  const plan = splitPlan(rec); // (worked out while the entry's old version is still there)
  const take = rec.type === 'out' && !d.goalSpend ? takePlan({ ...rec, from: d.from }) : null;
  const old = S.tx.find((t) => t.id === rec.id);
  const tpl = d.fromRepeat ? S.tx.find((t) => t.id === d.fromRepeat) : null;
  if (d.fromRepeat) rec.fromRepeat = d.fromRepeat;
  if (tpl) {
    if (!d.repeatOn) stopRepeat(tpl); else if (!tpl.repeat) startRepeat(tpl);
  } else if (d.repeatOn && canRepeat(rec)) {
    startRepeat(rec, old && old.repeat && old.date === rec.date ? old.repeatNext : null);
  }
  const i = S.tx.findIndex((t) => t.id === rec.id);
  // An expense that was “paid for a goal”, changed: the goal's “already paid” line follows it (a lower
  // amount gives money back to the envelope, a higher one takes more — never more than it holds).
  if (old && rec.type === 'out' && (old.amount !== rec.amount || old.currency !== rec.currency || old.date !== rec.date)) {
    for (const g of S.goals) for (const c of g.contribs) {
      if (c.txId !== rec.id || !(c.amount < 0)) continue;
      const was = -c.amount, want = roundCur(g.currency === rec.currency ? rec.amount : conv(rec.amount, rec.currency, g.currency), g.currency);
      if (want <= 0) continue;
      c.amount = -(want > was ? was + Math.min(want - was, Math.max(0, goalSaved(g))) : want);
      c.date = rec.date;
    }
  }
  if (i >= 0) S.tx[i] = rec; else S.tx.push(rec);
  const split = applySplit(rec, plan);
  const splitNote = split.n ? ` — ${fmt(split.sum, rec.currency)} went into ${split.n === 1 ? split.name : plural(split.n, 'goal')}` : '';
  const takeNote = applyTake(rec, take);
  const spendGoal = i < 0 && rec.type === 'out' && d.goalSpend ? goalById(d.goalSpend) : null;
  // (paid in the other currency: taken from the envelope at the dollar rate)
  const paidIn = spendGoal ? roundCur(spendGoal.currency === rec.currency ? rec.amount : conv(rec.amount, rec.currency, spendGoal.currency), spendGoal.currency) : 0;
  if (spendGoal && paidIn > 0) {
    const t = Math.min(paidIn, goalSaved(spendGoal));
    if (t > 0) spendGoal.contribs.push({ id: uid(), amount: -t, date: rec.date, note: rec.person ? `Paid — ${rec.person}` : 'Paid', txId: rec.id });
    // A part-payment (like a first instalment) leaves the goal open; the last one closes it and
    // whatever is still in the envelope goes back to free money.
    if (d.goalLast) {
      const rest = goalSaved(spendGoal);
      if (rest > 0.004) spendGoal.contribs.push({ id: uid(), amount: -rest, date: rec.date, note: 'Left over — back to free money', left: rec.id }); // (deleting the entry puts it back)
      spendGoal.paid = rec.date;
    }
  }
  const outCur = rec.type === 'out' ? rec.currency : rec.type === 'transfer' && rec.toCurrency !== rec.currency ? rec.currency : null;
  UI.flashId = rec.id;
  save();
  buzz();
  txDone();
  render();
  if (outCur && goalsShort(outCur)) toast(`Your goals now hold ${fmtG(-freeMoney(outCur), outCur)} more than you have`, { label: 'Fix', run: () => openFix(outCur) });
  else if (spendGoal) toast(spendGoal.paid ? `${spendGoal.name} — paid ✓` : `Paid ${fmt(rec.amount, rec.currency)} · ${fmtG(goalSaved(spendGoal), spendGoal.currency)} left in ${spendGoal.name}`);
  else if (i >= 0) toast('Changes saved' + splitNote + takeNote);
  else if (rec.type === 'transfer' && rec.toCurrency !== rec.currency) toast(`Exchanged ${fmt(rec.amount, rec.currency)} → ${fmt(rec.toAmount, rec.toCurrency)}`);
  else if (rec.type === 'transfer') toast(`Moved ${fmt(rec.amount, rec.currency)} · ${acc(rec.account).name} → ${acc(rec.toAccount).name}`);
  else if (rec.groupId) toast(`${rec.person || 'Payment'} · ${grp(rec.groupId).name} · ${fmt(rec.amount, rec.currency)}${splitNote}`);
  else toast(`${rec.type === 'in' ? 'Money in' : 'Money out'} · ${fmt(rec.amount, rec.currency)}${rec.repeat ? ' · every month' : ''}${splitNote}${takeNote}`);
  if (rec.repeat && runRepeats()) render();
}

// ================= Every month =================
// An entry marked "Every month" adds a copy of itself on the same day each month (from the next
// month on; months before today are not back-filled). Copies carry fromRepeat, so their switch stops the series.
const canRepeat = (d) => d.type !== 'transfer' && !d.lesson && !(d.type === 'in' && grp(d.groupId));
const repeatTemplate = (d) => (d.fromRepeat ? S.tx.find((t) => t.id === d.fromRepeat) || null : d.id ? S.tx.find((t) => t.id === d.id) || null : null);
const ordinal = (n) => n + (n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th');
function monthAfter(date, day) {
  const [y, m] = date.split('-').map(Number);
  const last = new Date(y, m + 1, 0).getDate();
  return `${m === 12 ? y + 1 : y}-${pad2((m % 12) + 1)}-${pad2(Math.min(day, last))}`;
}
function startRepeat(t, next) {
  t.repeat = 'monthly';
  t.repeatDay = Number(t.date.slice(8));
  let n = next || monthAfter(t.date, t.repeatDay);
  while (n < todayIso()) n = monthAfter(n, t.repeatDay); // today's copy is still added
  t.repeatNext = n;
}
function stopRepeat(t) { delete t.repeat; delete t.repeatDay; delete t.repeatNext; }
// Add the copies that are due (at start and when coming back to the app).
function runRepeats() {
  const today = todayIso(), added = [];
  for (const t of S.tx.filter((x) => x.repeat === 'monthly')) {
    let guard = 0;
    while (t.repeatNext <= today && guard++ < 24) {
      const copy = { ...t, id: uid(), date: t.repeatNext, createdAt: Date.now(), fromRepeat: t.id };
      stopRepeat(copy);
      delete copy.from; // (monthly copies come from free money; goals are only used when you choose them)
      const plan = splitPlan(copy);
      S.tx.push(copy);
      applySplit(copy, plan);
      added.push(copy);
      t.repeatNext = monthAfter(t.repeatNext, t.repeatDay);
    }
  }
  if (!added.length) return false;
  save();
  const a = added[0];
  toast(added.length === 1 ? `Added this month's ${a.person || cat(a.type, a.category).name} · ${fmt(a.amount, a.currency)}` : `Added ${added.length} monthly entries`);
  return true;
}


// ================= Accounts =================
let accId = null;
function openAccount(id) { accId = id; openSheet(accountHtml(), null); }
function accountHtml() {
  const a = acc(accId);
  const list = S.tx.filter((t) => t.account === a.id || (t.type === 'transfer' && t.toAccount === a.id)).sort(sortTx);
  const bal = (c) => accBalance(a.id, c);
  const lines = ['UZS', 'USD'].filter((c) => bal(c) || c === UI.cur);
  return sheetHead('', `<button data-act="edit-account" data-id="${a.id}">Edit</button>`, '<button data-act="close-sheet">Done</button>') + `
  <div class="sheet-body" data-back="acc">
    <div class="gd-hero">
      ${accIc(a, 'xl')}
      <div class="gd-name">${esc(a.name)}</div>
      ${lines.map((c, i) => `<div class="${i ? 'gd-amt' : 'acc-hero-bal'} num">${fmt(bal(c), c)}</div>`).join('')}
    </div>
    ${a.closed ? '<p class="hint" style="text-align:center;margin-top:14px">This account is closed. Its entries stay in History. Tap Edit to open it again.</p>' : `<div class="btn-row" style="margin-top:18px">
      <button class="btn" data-act="add-to-acc" data-id="${a.id}">＋ Add entry</button>
      ${openAccs().length > 1 ? `<button class="btn grey" data-act="transfer-from" data-id="${a.id}">Transfer</button>` : ''}
    </div>
    ${typeof splitCard === 'function' ? splitCard(a) : ''}`}
    <div class="form-label">Latest</div>
    ${list.length ? `<div class="group">${list.slice(0, 25).map((t) => txRow(t, true, true)).join('')}</div>
      ${list.length > 25 ? `<div class="actions"><button class="btn soft" data-act="acc-history" data-id="${a.id}">See all ${list.length} in History</button></div>` : ''}`
      : '<p class="hint">Nothing here yet.</p>'}
  </div>`;
}
let adraft = null;
function openAccountForm(id) {
  const a = id ? acc(id) : null;
  adraft = a ? JSON.parse(JSON.stringify(a)) : { id: null, name: '', kind: 'card', color: '#007AFF', opening: { UZS: 0, USD: 0 } };
  openSheet(accountFormHtml(), mountAccountForm);
}
function accountFormHtml() {
  const d = adraft, editing = !!d.id;
  return sheetHead(editing ? 'Edit account' : 'New account',
    editing ? `<button data-act="account" data-id="${d.id}">Cancel</button>` : '<button data-act="close-sheet">Cancel</button>',
    '<button data-act="save-account">Save</button>') + `
  <div class="sheet-body">
    <div class="gd-hero" id="acc-preview">${accIc(d, 'xl')}</div>
    <div class="form-label">Name</div>
    <div class="group"><label class="field"><input id="a-name" style="text-align:left" placeholder="e.g. Humo card, Uzcard, Visa, Savings" value="${esc(d.name)}" autocomplete="off" enterkeyhint="done" maxlength="40"></label></div>
    <div class="form-label">Type</div>
    <div class="kinds">${ACC_KINDS.map((k) => `<button class="cat ${d.kind === k.id ? 'on' : ''}" data-act="acc-kind" data-v="${k.id}">${ic(k.g, d.color, 'lg')}<span>${k.name}</span></button>`).join('')}</div>
    <div class="form-label">Colour</div>
    ${swatches('acc-color', d.color)}
    <div class="form-label">Money already there</div>
    <div class="group plain">
      <label class="row field"><span>so'm</span><input id="a-uzs" inputmode="decimal" placeholder="0" value="${shownAmount(d.opening.UZS, 'UZS')}" autocomplete="off"></label>
      <label class="row field"><span>$</span><input id="a-usd" inputmode="decimal" placeholder="0" value="${shownAmount(d.opening.USD, 'USD')}" autocomplete="off"></label>
    </div>
    <p class="hint">How much was in this account before your first entry here. It isn't counted as money coming in.</p>
    <div class="actions">
      <button class="btn" data-act="save-account">${editing ? 'Save changes' : 'Create account'}</button>
      ${editing && d.closed ? `<button class="btn soft" data-act="reopen-account" data-id="${d.id}">Open this account again</button>` : ''}
      ${editing && !d.closed && openAccs().length > 1 ? `<button class="btn danger" data-act="del-account" data-id="${d.id}">${accUsed(d.id) ? 'Close account' : 'Delete account'}</button>` : ''}
    </div>
  </div>`;
}
function mountAccountForm(sh) {
  const name = $('#a-name', sh), uzs = $('#a-uzs', sh), usd = $('#a-usd', sh);
  const sync = () => sh.querySelectorAll('[data-act="save-account"]').forEach((b) => { b.disabled = !adraft.name.trim(); });
  name.addEventListener('input', () => { adraft.name = name.value; sync(); });
  uzs.addEventListener('input', () => { const r = typedAmount(uzs.value, 'UZS'); uzs.value = r.shown; adraft.opening.UZS = r.value; });
  usd.addEventListener('input', () => { const r = typedAmount(usd.value, 'USD'); usd.value = r.shown; adraft.opening.USD = r.value; });
  blurOnEnter(sh);
  sync();
}
function saveAccount() {
  const d = adraft;
  if (!d.name.trim()) return;
  const rec = { id: d.id || uid(), name: d.name.trim(), kind: d.kind, color: d.color, opening: { UZS: roundCur(d.opening.UZS, 'UZS'), USD: roundCur(d.opening.USD, 'USD') } };
  if (d.closed) rec.closed = true;
  const i = S.accounts.findIndex((a) => a.id === rec.id);
  if (i >= 0) S.accounts[i] = rec; else S.accounts.push(rec);
  save(); buzz(); render();
  if (i >= 0) { openAccount(rec.id); toast('Account updated'); }
  else { closeSheet(); toast(`${rec.name} added`); }
}
// An account that any entry (or student record) uses is CLOSED, never merged into another one: its entries keep saying
// which account paid, and stay in History with its name (audit B10). An account nothing uses is simply deleted.
const accUsed = (id) => S.tx.some((t) => t.account === id || t.toAccount === id) || (S.records || []).some((r) => r.account === id);
async function deleteAccount(id) {
  const a = S.accounts.find((x) => x.id === id);
  const others = openAccs().filter((x) => x.id !== id);
  if (!a || a.closed || !others.length) return;
  if (!accUsed(id)) {
    const hasMoney = a.opening.UZS || a.opening.USD;
    const ok = await ask({ title: `Delete “${a.name}”?`, msg: hasMoney ? `It has no entries. The money already there (${['UZS', 'USD'].filter((c) => a.opening[c]).map((c) => fmt(a.opening[c], c)).join(' and ')}) leaves your total.` : 'It has no entries.', ok: 'Delete account', destructive: true });
    if (!ok) return;
    const idx = S.accounts.indexOf(a);
    S.accounts = S.accounts.filter((x) => x !== a);
    if (UI.hAcc === id) UI.hAcc = 'all';
    save(); closeSheet(); render();
    undoToast('Account deleted', () => { if (!S.accounts.some((x) => x.id === id)) S.accounts.splice(Math.min(idx, S.accounts.length), 0, a); });
    return;
  }
  // what is still in it goes to another account first, as an ordinary transfer you can see in History
  const target = others[0];
  const left = ['UZS', 'USD'].map((c) => [c, accBalance(id, c)]).filter(([c, v]) => Math.abs(v) >= (c === 'USD' ? 0.005 : 0.5));
  const ok = await ask({
    title: `Close “${a.name}”?`,
    msg: `${left.length ? `The ${left.map(([c, v]) => fmt(v, c)).join(' and ')} still in it moves to “${target.name}”. ` : ''}It is hidden from Home and the account lists. Its entries stay in History. You can open it again in Settings.`,
    ok: 'Close account', destructive: true,
  });
  if (!ok) return;
  const made = left.map(([c, v]) => {
    const amt = roundCur(Math.abs(v), c);
    return { id: uid(), type: 'transfer', amount: amt, currency: c, account: v > 0 ? id : target.id, toAccount: v > 0 ? target.id : id, toCurrency: c, toAmount: amt, date: todayIso(), note: `${a.name} closed`, createdAt: Date.now() };
  });
  S.tx.push(...made);
  a.closed = true;
  ['in', 'out'].forEach((k) => { if (UI.lastAcc[k] === id) UI.lastAcc[k] = null; });
  save(); closeSheet(); render();
  undoToast(`${a.name} closed`, () => {
    const ids = new Set(made.map((t) => t.id));
    S.tx = S.tx.filter((t) => !ids.has(t.id));
    const x = S.accounts.find((y) => y.id === id); if (x) delete x.closed;
  });
}
function reopenAccount(id) {
  const a = S.accounts.find((x) => x.id === id);
  if (!a || !a.closed) return;
  delete a.closed;
  save(); render();
  openAccount(id);
  toast(`${a.name} is open again`);
}

// ================= Categories =================
let catType = 'out';
let catsBack = null; // 17 Nov 2026: set when the list was opened from an entry's form, so Back and Done return to that entry
function openCats(type) { catType = type || catType; openSheet(catsHtml(), mountCats); }
function catsHtml() {
  const count = (id) => S.tx.filter((t) => t.type === catType && t.category === id).length;
  return sheetHead('Categories', `<button data-act="${catsBack ? 'cats-back' : 'settings'}">Back</button>`, `<button data-act="${catsBack ? 'cats-back' : 'close-sheet'}">Done</button>`) + `
  <div class="sheet-body">
    <div class="seg full">${segButtons('cats-type', [['in', 'Money in'], ['out', 'Money out']], catType)}</div>
    <div class="group sort-list" id="cat-list" style="margin-top:14px">
      ${S.cats[catType].map((c) => `<div class="row sortable" data-sort data-id="${c.id}">
        <button class="row-link" data-act="edit-cat" data-id="${c.id}">${catIc(c)}<div class="row-main"><div class="row-title">${esc(c.name)}</div><div class="row-sub">${(count(c.id) === 1 ? '1 entry' : count(c.id) + ' entries')}</div></div></button>
        ${c.id === OTHER_CAT[catType] ? '' : `<button class="cat-del" data-act="del-cat-row" data-id="${c.id}" aria-label="Delete ${esc(c.name)}"><svg class="gl" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16"/><path d="M9 7V4.5h6V7"/><path d="M6.5 7l1 13h9l1-13"/><path d="M10 11v5.5M14 11v5.5"/></svg></button>`}
        <span class="drag" aria-label="Drag to reorder">${glyph('grip')}</span>
      </div>`).join('')}
    </div>
    <p class="hint">Drag ⠿ to change the order you see them in. Tap a category to rename it or change its icon and colour. The red bin deletes it.</p>
    <div class="actions"><button class="btn soft" data-act="new-cat">＋ New category</button></div>
  </div>`;
}
function mountCats(sh) {
  makeSortable($('#cat-list', sh), (from, to) => {
    const list = S.cats[catType];
    const [c] = list.splice(from, 1);
    list.splice(to, 0, c);
    save();
    refreshSheet(catsHtml(), mountCats);
  });
}
let cdraft = null;
function openCatForm(type, id, back) {
  const c = id ? S.cats[type].find((x) => x.id === id) : null;
  cdraft = c ? { ...c, type, back } : { id: null, type, name: '', g: 'tag', c: PALETTE[3], back };
  openSheet(catFormHtml(), mountCatForm);
}
// the icon picker: every icon as a small coloured tile, by topic (6 Nov 2026)
function iconPickerHtml(d) {
  const secs = (window.ICON_SECTIONS || [['Icons', CAT_GLYPHS]]).map(([n, l]) => [n, l.filter((g) => CAT_GLYPHS.includes(g))]).filter((x) => x[1].length);
  return `<div class="icon-picker">${secs.map(([n, l]) => `<div><h4>${n}</h4><div class="icon-grid">${l.map((g) => `<button class="${d.g === g ? 'on' : ''}" data-act="cat-glyph" data-v="${g}" aria-label="${g}">${ic(g, d.c)}</button>`).join('')}</div></div>`).join('')}</div>`;
}
function catFormHtml() {
  const d = cdraft, editing = !!d.id, isOther = d.id === OTHER_CAT[d.type];
  return sheetHead(editing ? 'Edit category' : 'New category', '<button data-act="cat-cancel">Cancel</button>', '<button data-act="save-cat">Save</button>') + `
  <div class="sheet-body">
    <div class="gd-hero" id="cat-preview">${ic(d.g, d.c, 'xl')}</div>
    <div class="form-label">Name</div>
    <div class="group"><label class="field"><input id="c-name" style="text-align:left" placeholder="e.g. Tutoring, Sadaqa, To'y gifts" value="${esc(d.name)}" autocomplete="off" enterkeyhint="done" maxlength="30"></label></div>
    <p class="hint">For money ${d.type === 'in' ? 'coming in' : 'going out'}.</p>
    ${editing && !isOther ? '<button class="btn danger" data-act="del-cat" style="margin:4px 0 6px">Delete category</button>' : ''}<!-- 11 Nov 2026: Delete sits right under the name, not below the long icon list -->
    <div class="form-label">Icon</div>
    ${iconPickerHtml(d)}
    <div class="form-label">Colour</div>
    ${swatches('cat-color', d.c)}
    <div class="actions">
      <button class="btn" data-act="save-cat">${editing ? 'Save changes' : 'Create category'}</button>
      
    </div>
  </div>`;
}
function mountCatForm(sh) {
  const name = $('#c-name', sh);
  const sync = () => sh.querySelectorAll('[data-act="save-cat"]').forEach((b) => { b.disabled = !cdraft.name.trim(); });
  name.addEventListener('input', () => { cdraft.name = name.value; sync(); });
  blurOnEnter(sh);
  sync();
}
function catBack() { const b = cdraft && cdraft.back; if (b) b(); else openCats(cdraft.type); }
function saveCat() {
  const d = cdraft;
  if (!d.name.trim()) return;
  const list = S.cats[d.type];
  const rec = { id: d.id || 'c' + uid(), name: d.name.trim(), g: d.g, c: d.c };
  const i = list.findIndex((x) => x.id === rec.id);
  if (i >= 0) list[i] = rec;
  else {
    const oi = list.findIndex((x) => x.id === OTHER_CAT[d.type]);
    list.splice(oi >= 0 ? oi : list.length, 0, rec); // new categories go before "Other"
  }
  save(); buzz(); render();
  if (d.back && draft && !d.id) draft.category = rec.id;
  catBack();
  toast(i >= 0 ? 'Category updated' : `${rec.name} added`);
}
async function deleteCat(row) { // row = { type, id } when the red bin in the list was tapped; otherwise the category being edited
  const d = row ? { ...S.cats[row.type].find((x) => x.id === row.id), type: row.type } : cdraft;
  if (!d.id || d.id === OTHER_CAT[d.type]) return;
  const n = S.tx.filter((t) => t.type === d.type && t.category === d.id).length;
  const ok = await ask({ title: `Delete “${d.name}”?`, msg: n ? `${n} entr${n === 1 ? 'y uses' : 'ies use'} it. They'll move to “${cat(d.type, OTHER_CAT[d.type]).name}”.` : 'No entries use it.', ok: 'Delete category', destructive: true });
  if (!ok) return;
  const idx = S.cats[d.type].findIndex((x) => x.id === d.id), rec = S.cats[d.type][idx], moved = [];
  if (idx < 0) return;
  S.cats[d.type].splice(idx, 1);
  S.tx.forEach((t) => { if (t.type === d.type && t.category === d.id) { t.category = OTHER_CAT[d.type]; moved.push(t); } });
  if (draft && draft.category === d.id) draft.category = null;
  save(); render();
  const again = () => { if (sheet && $('#cat-list', sheet.sh)) refreshSheet(catsHtml(), mountCats); };
  if (row) again(); else catBack();
  undoToast(n ? `${rec.name} deleted · ${n} entr${n === 1 ? 'y' : 'ies'} moved to ${cat(d.type, OTHER_CAT[d.type]).name}` : `${rec.name} deleted`, () => {
    if (!S.cats[d.type].some((x) => x.id === rec.id)) S.cats[d.type].splice(Math.min(idx, S.cats[d.type].length), 0, rec);
    moved.forEach((t) => { if (S.tx.includes(t) && t.category === OTHER_CAT[d.type]) t.category = rec.id; });
    again();
  });
}

// ================= Goals (forms & detail) =================
let gdraft = null;
function openGoalForm(id) {
  const g = id ? S.goals.find((x) => x.id === id) : null;
  const now = new Date();
  const later = iso(new Date(now.getFullYear(), now.getMonth() + 6, now.getDate()));
  gdraft = g
    ? { id: g.id, name: g.name, icon: g.icon, target: g.target, currency: g.currency, deadline: g.deadline || later, initial: 0, open: !!g.open, auto: g.auto || 0, paid: !!g.paid, paused: !!g.paused }
    : { id: null, name: '', icon: 'target', target: 0, currency: UI.cur, deadline: later, initial: 0, open: false, auto: 0 };
  openSheet(goalFormHtml(), mountGoalForm);
}
// Split money in, right in the goal: what % of every money in goes here (steps of 2.5), never more
// than the other goals leave free.
function goalAutoMax() {
  const g = gdraft.id ? goalById(gdraft.id) : null;
  return 100 - (splitTotal() - (g && goalOn(g) ? g.auto || 0 : 0));
}
function goalAutoHint(d) {
  const ex = d.currency === 'USD' ? 100 : 1000000;
  if (d.auto > 0) return `From every ${fmt(ex, d.currency)} that comes in, <b>${fmt((ex * d.auto) / 100, d.currency)}</b> goes here by itself.`;
  return goalAutoMax() <= 0 ? 'All of every money in already goes into other goals.' : 'Nothing goes here by itself. Tap + to put a part of every money in here.';
}
function syncGoalAuto(sh) {
  const st = $('#g-auto', sh);
  if (!st) return;
  const [minus, plus] = $$('button', st), b = $('b', st), v = `${gdraft.auto || 0}%`;
  if (b.textContent !== v) { b.textContent = v; b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); }
  minus.disabled = !(gdraft.auto > 0);
  plus.disabled = (gdraft.auto || 0) >= goalAutoMax();
  $('#g-auto-hint', sh).innerHTML = goalAutoHint(gdraft);
}
// A goal with lines keeps its currency: its lines would keep their numbers under the new sign (5 000 000 so'm would become
// $5,000,000 — audit B1). Only that one currency is offered then.
const goalCurLocked = (d) => !!d.id && !!goalById(d.id) && goalById(d.id).contribs.length > 0;
const goalCurItems = (d) => (goalCurLocked(d) ? curItems.filter(([v]) => v === d.currency) : curItems);
function goalFormHtml() {
  const d = gdraft, editing = !!d.id;
  return sheetHead(editing ? 'Edit goal' : 'New goal',
    editing ? `<button data-act="goal" data-id="${d.id}">Cancel</button>` : '<button data-act="close-sheet">Cancel</button>',
    '<button data-act="save-goal">Save</button>') + `
  <div class="sheet-body">
    <div class="form-label" style="margin-top:6px">Icon</div>
    <div class="emojis">${GOAL_ICONS.map((x) => `<button data-act="pick-icon" data-v="${x.id}" class="${d.icon === x.id ? 'on' : ''}">${ic(x.id, x.c)}</button>`).join('')}</div>
    <div class="form-label">What are you saving for?</div>
    <div class="group"><label class="field"><input id="g-name" style="text-align:left" placeholder="e.g. New phone, Trip, Laptop" value="${esc(d.name)}" autocomplete="off" enterkeyhint="done"></label></div>
    <div class="form-label">How much do you need?</div>
    <div class="seg full" style="margin-bottom:10px">${segButtons('goal-kind', [['target', 'A set amount'], ['open', 'No limit']], d.open ? 'open' : 'target')}</div>
    ${d.open ? `<div class="group plain">
      <div class="row field"><span style="flex:1">Saved in</span><div class="seg sm">${segButtons('goal-cur', goalCurItems(d), d.currency)}</div></div>
      ${editing ? '' : `<label class="row field"><span>Put aside now</span><input id="g-init" inputmode="decimal" placeholder="0 (optional)" value="${shownAmount(d.initial, d.currency)}" autocomplete="off"></label>`}
    </div>` : `<div class="card amount-box" style="padding:14px 12px 12px">
      <input class="amount-input num" id="g-target" inputmode="decimal" placeholder="0" value="${shownAmount(d.target, d.currency)}" autocomplete="off" style="font-size:38px" aria-label="Target amount">
      <div class="cur-pill"><div class="seg sm">${segButtons('goal-cur', goalCurItems(d), d.currency)}</div></div>
    </div>
    <div class="form-label">By when?</div>
    <div class="group plain">
      <label class="row field"><span>Date</span><input type="date" id="g-date" value="${d.deadline}"></label>
      ${editing ? '' : `<label class="row field"><span>Put aside now</span><input id="g-init" inputmode="decimal" placeholder="0 (optional)" value="${shownAmount(d.initial, d.currency)}" autocomplete="off"></label>`}
    </div>`}
    ${editing ? '' : `<div class="quick" id="g-free-chip"></div><p class="hint" id="g-free"></p>
    <div class="group plain" style="margin-top:12px"><div class="row field"><span style="flex:1">Leave out of my total</span><label class="switch"><input type="checkbox" id="g-apart-new" ${d.apart ? 'checked' : ''} aria-label="Leave this goal out of my total balance"><i></i></label></div></div>
    <p class="hint">On: the money stays in this goal, but your total balance on Overview doesn't count it.</p>`}
    ${goalCurLocked(d) ? `<p class="hint">This goal already holds money, so it stays in ${d.currency === 'UZS' ? "so'm" : 'dollars'}.</p>` : ''}
    <p class="hint" id="g-preview"></p>
    ${d.paid ? '' : d.paused ? `<p class="hint">This goal is paused, so it takes nothing from money in${d.auto > 0 ? ` (its ${d.auto}% is kept for when you turn it back on)` : ''}.</p>` : `<div class="form-label">Of every money in</div>
    <div class="group plain"><div class="row field"><span style="flex:1">Goes here by itself</span><div class="stepper" id="g-auto"><button data-act="g-auto" data-v="-2.5" aria-label="Less">${glyph('minus')}</button><b class="num">${d.auto || 0}%</b><button data-act="g-auto" data-v="2.5" aria-label="More">${glyph('plus')}</button></div></div></div>
    <p class="hint" id="g-auto-hint">${goalAutoHint(d)}</p>`}
    <div class="actions">
      <button class="btn" data-act="save-goal">${editing ? 'Save changes' : 'Create goal'}</button>
      ${editing ? `<button class="btn danger" data-act="del-goal" data-id="${d.id}">Delete goal</button>` : ''}
    </div>
  </div>`;
}
function mountGoalForm(sh) {
  const name = $('#g-name', sh), target = $('#g-target', sh), date = $('#g-date', sh), init = $('#g-init', sh);
  const sync = () => {
    const d = gdraft;
    const free = Math.max(0, freeMoney(d.currency));
    const tooMuch = !d.id && d.initial > free + 0.004;
    const ok = d.name.trim() && (d.open || (d.target > 0 && d.deadline)) && !tooMuch;
    sh.querySelectorAll('[data-act="save-goal"]').forEach((b) => { b.disabled = !ok; });
    const fh = $('#g-free', sh), fc = $('#g-free-chip', sh);
    if (fh) {
      fh.innerHTML = tooMuch
        ? `<b style="color:var(--danger)">You only have ${fmt(free, d.currency)} free.</b> Lower the amount — you can move money from other goals after creating this one.`
        : `Free money you can put aside: <b>${fmt(free, d.currency)}</b>`;
      fc.innerHTML = free > 0 ? `<button data-act="g-all-free">Put all my free money here · ${fmt(free, d.currency)}</button>` : '';
    }
    const p = $('#g-preview', sh);
    if (d.open) p.textContent = 'No amount or date — it keeps collecting. Add to it any time, and take money out whenever you need it.';
    else if (d.target > 0 && d.deadline) {
      const saved = d.id ? goalSaved(S.goals.find((g) => g.id === d.id)) : d.initial;
      const st = goalStats({ ...d, contribs: [{ amount: saved }], start: todayIso() });
      p.innerHTML = st.daysLeft > 0 && st.left > 0 ? `${st.pace} to reach it by ${medDate(d.deadline)}.` : st.left <= 0 ? '🎉 You already have enough for this goal.' : 'Pick a date in the future.';
    } else p.textContent = 'The app works out how much to put aside each month to reach your goal in time.';
  };
  name.addEventListener('input', () => { gdraft.name = name.value; sync(); });
  if (target) target.addEventListener('input', () => { const r = typedAmount(target.value, gdraft.currency); target.value = r.shown; gdraft.target = r.value; sync(); });
  if (date) date.addEventListener('change', () => { gdraft.deadline = date.value; sync(); });
  if (init) init.addEventListener('input', () => { const r = typedAmount(init.value, gdraft.currency); init.value = r.shown; gdraft.initial = r.value; sync(); });
  const ap = $('#g-apart-new', sh);
  if (ap) ap.addEventListener('change', () => { gdraft.apart = ap.checked; });
  blurOnEnter(sh);
  sync();
  syncGoalAuto(sh);
}
function saveGoal() {
  const d = gdraft;
  if (!(d.name.trim() && (d.open || (d.target > 0 && d.deadline)))) return;
  const kind = d.open ? { open: true, target: 0, deadline: '' } : { target: roundCur(d.target, d.currency), deadline: d.deadline };
  const auto = clamp(Math.round((d.auto || 0) * 2) / 2, 0, goalAutoMax());
  if (d.id) {
    const g = S.goals.find((x) => x.id === d.id);
    Object.assign(g, { name: d.name.trim(), icon: d.icon, currency: goalCurLocked(d) ? g.currency : d.currency }, kind);
    if (d.open) delete g.paid; else delete g.open;
    if (goalOn(g)) { if (auto > 0) g.auto = auto; else delete g.auto; }
    save(); render();
    openGoal(g.id);
    toast('Goal updated');
  } else {
    const g = { id: uid(), name: d.name.trim(), icon: d.icon, currency: d.currency, ...kind, start: todayIso(), createdAt: Date.now(), contribs: [] };
    if (auto > 0) g.auto = auto;
    if (d.apart) g.apart = true;
    const init = Math.min(roundCur(d.initial, d.currency), Math.max(0, freeMoney(d.currency)));
    if (init > 0) g.contribs.push({ id: uid(), amount: init, date: todayIso(), note: 'Added from free money' });
    S.goals.push(g);
    save(); buzz(); closeSheet(); render();
    toast('Goal created');
  }
}
let gid = null;
const apartHint = (g) => (g.apart
  ? `Your total balance on Overview doesn't count the <b class="num">${fmtG(goalSaved(g), g.currency)}</b> in this goal.`
  : 'The money in this goal is counted in your total balance.');
function openGoal(id) { gid = id; openSheet(goalDetailHtml(), null); }
function goalDetailHtml() {
  const g = S.goals.find((x) => x.id === gid);
  if (!g) return sheetHead('', '', '<button data-act="close-sheet">Done</button>') + '<div class="sheet-body"></div>';
  const st = goalStats(g), cur = g.currency, gi = goalIcon(g);
  const free = freeMoney(cur);
  const contribs = [...g.contribs].sort((a, b) => b.date.localeCompare(a.date) || 0);
  return sheetHead('', `<button data-act="edit-goal" data-id="${g.id}">Edit</button>`, '<button data-act="close-sheet">Done</button>') + `
  <div class="sheet-body">
    <div class="gd-hero">
      ${ic(gi.id, gi.c, 'xl')}
      <div class="gd-name">${esc(g.name)}</div>
      <div class="gd-amt">${g.open ? 'No set amount — just saving' : `Goal <b class="num">${fmtG(g.target, cur)}</b> · by ${medDate(g.deadline)}`}</div>
      <div style="margin-top:10px"><span class="chip ${st.status[0]}">${st.status[1]}</span></div>
    </div>
    <section class="card" style="margin-top:18px">
      ${goalBar(g, st, true)}
      <div class="gc-pace">${glyph(st.paused ? 'clock' : g.open ? 'coins' : 'calendar')}<span>${st.pace}${goalOn(g) && st.left > 0 && st.daysLeft > 0 ? ` · ${daysLeftText(st.daysLeft)}` : ''}</span></div>
      ${g.auto > 0 && goalOn(g) ? `<div class="gc-pace">${glyph('split')}<span>Gets <b>${g.auto}%</b> of every money in${!g.open && st.left <= 0 ? ' (full now, takes nothing)' : ''} · <button class="link inl" data-act="split">Change</button></span></div>` : ''}
    </section>
    ${!g.paid && (st.left > 0 || g.open) ? `<p class="hint">Free money you can add: <b class="num ${free > 0 ? 'in' : ''}">${fmtG(Math.max(0, free), cur)}</b></p>` : ''}
    <div class="btn-row" style="margin-top:14px">
      <button class="btn" data-act="goal-move" data-v="1">＋ Add money</button>
      <button class="btn grey" data-act="goal-move" data-v="-1" ${st.saved > 0 ? '' : 'disabled'}>Take out</button>
    </div>
    ${st.saved > 0 ? `<button class="btn soft" style="margin-top:10px" data-act="goal-spend">${glyph('receipt')} ${g.open ? 'Spend from it' : 'I paid for it (all or part)'}</button>` : ''}
    ${g.paid ? '' : `<button class="btn ${g.paused ? '' : 'grey'}" style="margin-top:10px" data-act="goal-pause">${g.paused ? 'Turn this goal back on' : 'Pause this goal'}</button>
    <p class="hint">${g.paused ? 'Paused: the money stays here and nothing goes in by itself. You can still add or take out money yourself.' : 'Not saving for this now? Pause it. The money stays, and you can turn it back on any time.'}</p>`}
    <div class="group plain" style="margin-top:14px"><div class="row field"><span style="flex:1">Leave out of my total</span><label class="switch"><input type="checkbox" id="g-apart" data-act="goal-apart" ${g.apart ? 'checked' : ''} aria-label="Leave this goal out of my total balance"><i></i></label></div></div>
    <p class="hint" id="g-apart-hint">${apartHint(g)}</p>
    <div class="form-label">History</div>
    ${contribs.length ? `<div class="group plain">${contribs.map((c) => `<button class="row" data-act="del-contrib" data-id="${c.id}"><div class="row-main"><div class="row-title">${esc(c.txId ? (c.note || 'Paid').replace(/^Spent — /, 'Paid — ') : c.note || (c.amount >= 0 ? 'Added' : 'Taken out'))}</div><div class="row-sub">${dayLabel(c.date)}${c.txId || c.spent ? ' · also in History' : ''}</div></div><div class="row-amt num ${c.amount >= 0 ? 'in' : ''}">${fmtG(c.amount, cur, { sign: true })}</div></button>`).join('')}</div>
      <p class="hint">Tap a line to remove it.</p>` : '<p class="hint">Nothing added yet. Use “Add money” whenever you put some aside.</p>'}
    <p class="hint" style="margin-top:16px">Goals only hold money you really have: your total balance is split into money in goals and free money. “I paid for it” records the expense and takes it from the envelope — all at once, or in parts like a fee paid in instalments.</p>
  </div>`;
}

// ---------- Moving money into, out of and between goals ----------
let mv = null; // { gid, dir: 1 add | -1 take out, amount, sources: [goal ids], dest: 'free' | goal id }
const goalById = (id) => S.goals.find((x) => x.id === id);
// Undo for goals (audit B9): put back or take away ONLY the lines one change touched — never a copy of all goals,
// which would also wipe any goal change made in the seconds after.
function pullContribs(test) { // takes the matching lines out of every goal; returns what to give back
  const out = [];
  S.goals.forEach((g) => { const gone = g.contribs.filter(test); if (gone.length) { out.push({ g, lines: gone, paid: g.paid }); g.contribs = g.contribs.filter((c) => !gone.includes(c)); } });
  return out;
}
function putContribs(list) {
  list.forEach(({ g, lines, paid }) => { if (!S.goals.includes(g)) return; g.contribs.push(...lines.filter((c) => !g.contribs.includes(c))); if (paid === undefined) delete g.paid; else g.paid = paid; });
}
function undoLines(lines, paid) { // lines a change added; paid = [[goal, its "paid" before]]
  return () => {
    S.goals.forEach((g) => { if (g.contribs.some((c) => lines.includes(c))) g.contribs = g.contribs.filter((c) => !lines.includes(c)); });
    paid.forEach(([g, v]) => { if (v === undefined) delete g.paid; else g.paid = v; });
    refreshGoalSheet();
  };
}
// (only when the open sheet really is a goal's page)
const refreshGoalSheet = () => { if (sheet && gid && $('[data-act="goal-move"]', sheet.sh)) refreshSheet(goalDetailHtml(), null); };
const siblingGoals = (g) => S.goals.filter((x) => x.id !== g.id && x.currency === g.currency);
function paceOf(g) {
  const st = goalStats(g);
  if (st.left <= 0 || st.daysLeft <= 0) return null;
  // a round amount in the currency shown, kept in the goal's own currency
  const cur = g.currency, d = dispCur(cur), step = d === 'UZS' ? 1000 : 1, left = conv(st.left, cur, d);
  const back = (v) => conv(v, d, cur);
  if (st.daysLeft >= 62) return { v: back(ceilTo(left / (st.daysLeft / 30.44), step)), u: 'month' };
  if (st.daysLeft >= 14) return { v: back(ceilTo(left / (st.daysLeft / 7), step)), u: 'week' };
  return { v: back(ceilTo(left / st.daysLeft, step)), u: 'day' };
}
function openMove(dir) {
  const g = goalById(gid);
  if (!g) return;
  mv = { gid: g.id, dir, amount: 0, sources: [], dest: 'free' };
  openSheet(moveHtml(), mountMove);
}
function moveState() {
  const g = goalById(mv.gid), cur = g.currency, free = Math.max(0, freeMoney(cur));
  const amt = roundCur(mv.amount, cur);
  if (mv.dir > 0) {
    const need = Math.max(0, amt - free);
    const donors = siblingGoals(g).filter((x) => goalSaved(x) > 0);
    const picked = mv.sources.reduce((a, id) => a + goalSaved(goalById(id)), 0);
    return { g, cur, free, amt, need, donors, picked, ok: amt > 0 && (need === 0 || picked >= need) };
  }
  const saved = goalSaved(g);
  return { g, cur, free, amt, saved, ok: amt > 0 && amt <= saved && (mv.dest === 'free' || !!goalById(mv.dest)) };
}
function moveHtml() {
  const s = moveState(), g = s.g, cur = s.cur;
  const chip = (v, label) => `<button data-act="mv-set" data-v="${v}">${label}</button>`;
  let chips = '', body = '';
  if (mv.dir > 0) {
    const st = goalStats(g), pace = paceOf(g);
    if (s.free > 0) chips += chip(s.free, `All my free money · ${fmtG(s.free, cur)}`);
    if (st.left > 0 && st.left !== s.free) chips += chip(st.left, `What's left · ${fmtG(st.left, cur)}`);
    if (pace && pace.v !== st.left) chips += chip(pace.v, `This ${pace.u} · ${fmtG(pace.v, cur)}`);
    body = `<div id="mv-extra">${moveExtra()}</div>`;
  } else {
    chips = chip(s.saved, `All of it · ${fmtG(s.saved, cur)}`);
    const others = siblingGoals(g);
    body = `<div class="form-label">Where does it go?</div>
      <div class="grp-pick"><button class="${mv.dest === 'free' ? 'on' : ''}" data-act="mv-dest" data-v="free">Back to free money</button>${others.map((x) => `<button class="${mv.dest === x.id ? 'on' : ''}" data-act="mv-dest" data-v="${x.id}" style="--c:${goalIcon(x).c}"><i></i>${esc(x.name)}</button>`).join('')}</div>
      <div id="mv-extra">${moveExtra()}</div>`;
  }
  return sheetHead(mv.dir > 0 ? `Add to ${esc(g.name)}` : `Take out of ${esc(g.name)}`, '<button data-act="goal" data-id="' + g.id + '">Cancel</button>', `<button data-act="mv-save" ${s.ok ? '' : 'disabled'}>Done</button>`) + `
  <div class="sheet-body">
    <div class="amount-box">
      <input class="amount-input num" id="mv-amt" inputmode="decimal" placeholder="0" value="${shownAmount(conv(mv.amount, cur, dispCur(cur)), dispCur(cur))}" autocomplete="off" enterkeyhint="done" aria-label="Amount">
      <div class="mv-sub">${mv.dir > 0 ? `Free money: <b class="num">${fmtG(s.free, cur)}</b>` : `In this goal: <b class="num">${fmtG(s.saved, cur)}</b>`}</div>
    </div>
    <div class="quick mv-chips">${chips}</div>
    ${body}
    <div class="actions"><button class="btn" data-act="mv-save" ${s.ok ? '' : 'disabled'}>${mv.dir > 0 ? 'Add to goal' : 'Take out'}</button></div>
  </div>`;
}
// The part of the sheet that depends on the amount (kept separate so typing never loses focus).
function moveExtra() {
  const s = moveState(), cur = s.cur;
  if (mv.dir < 0) {
    if (s.amt > s.saved) return `<div class="blk-warn bad">${glyph('coins')}<div><b>Only ${fmtG(s.saved, cur)} is in this goal</b><span>Lower the amount.</span></div></div>`;
    return '';
  }
  if (!s.amt || !s.need) return s.amt ? `<p class="hint">${fmtG(s.amt, cur)} of your free money will be set aside for ${esc(s.g.name)}.</p>` : '';
  if (!s.donors.length) {
    return `<div class="blk-warn bad">${glyph('coins')}<div><b>You only have ${fmtG(s.free, cur)} free</b><span>Add the money as “Money in” first, or lower the amount. Goals can't hold money you don't have.</span></div></div>`;
  }
  return `<div class="blk-warn">${glyph('coins')}<div><b>${fmtG(s.need, cur)} more than your free money</b><span>Take it from another goal — tap the ones to use:</span></div></div>
    <div class="group plain" style="margin-top:8px">${s.donors.map((x) => { const on = mv.sources.includes(x.id); return `<button class="row field" data-act="mv-src" data-v="${x.id}">${ic(goalIcon(x).id, goalIcon(x).c, 'sm')}<span style="flex:1;min-width:0">${esc(x.name)}<small class="muted" style="display:block;font-size:12px">has ${fmtG(goalSaved(x), cur)}</small></span><span class="tick ${on ? 'on' : ''}">${glyph('check')}</span></button>`; }).join('')}</div>
    <p class="hint">${s.picked >= s.need ? `${fmtG(s.need, cur)} will move from ${mv.sources.map((id) => esc(goalById(id).name)).join(', ')}.` : `Pick goals holding at least ${fmtG(s.need, cur)}.`}</p>`;
}
function mountMove(sh) {
  const inp = $('#mv-amt', sh);
  inp.addEventListener('input', () => {
    const g = goalById(mv.gid), cur = g.currency, d = dispCur(cur);
    const r = typedAmount(inp.value, d);
    inp.value = r.shown;
    mv.amount = d === cur ? r.value : snapMove(g, conv(r.value, d, cur));
    syncMove(sh);
  });
  blurOnEnter(sh);
}
// An amount typed in the other currency lands a little off after converting: within one cent (or
// one so'm) of all the free money, all that's in the goal or what's left, it means exactly that.
function snapMove(g, v) {
  const d = dispCur(g.currency), tol = Math.abs(conv(d === 'USD' ? 0.01 : 1, d, g.currency)) * 0.6;
  const hit = [Math.max(0, freeMoney(g.currency)), goalSaved(g), goalStats(g).left].find((x) => x > 0 && Math.abs(v - x) <= tol);
  return hit != null ? hit : roundCur(v, g.currency);
}
function syncMove(sh) {
  const s = moveState();
  $('#mv-extra', sh).innerHTML = moveExtra();
  sh.querySelectorAll('[data-act="mv-save"]').forEach((b) => { b.disabled = !s.ok; });
}
function saveMove() {
  const s = moveState();
  if (!s.ok) return;
  const g = s.g, cur = s.cur, amt = s.amt, today = todayIso();
  const savedBefore = goalSaved(g), lines = [], paid = [];
  const add = (x, c) => { x.contribs.push(c); lines.push(c); }; // (Undo takes back exactly these lines)
  const unpay = (x) => { if ('paid' in x) { paid.push([x, x.paid]); delete x.paid; } };
  let msg;
  if (mv.dir > 0) {
    let need = s.need;
    const used = [];
    for (const id of mv.sources) {
      if (need <= 0) break;
      const x = goalById(id), t = roundCur(Math.min(goalSaved(x), need), cur);
      if (t <= 0) continue;
      const pair = uid();
      add(x, { id: uid(), amount: -t, date: today, note: `Moved to ${g.name}`, pair });
      add(g, { id: uid(), amount: t, date: today, note: `Moved from ${x.name}`, pair });
      used.push(x.name);
      need -= t;
    }
    const fromFree = roundCur(amt - (s.need - Math.max(0, need)), cur);
    if (fromFree > 0) add(g, { id: uid(), amount: fromFree, date: today, note: 'Added from free money' });
    unpay(g);
    msg = used.length ? `${fmtG(amt, cur)} → ${g.name} (incl. from ${used.join(', ')})` : `${fmtG(amt, cur)} added to ${g.name}`;
  } else if (mv.dest === 'free') {
    add(g, { id: uid(), amount: -amt, date: today, note: 'Back to free money' });
    msg = `${fmtG(amt, cur)} is free money again`;
  } else {
    const x = goalById(mv.dest), pair = uid();
    add(g, { id: uid(), amount: -amt, date: today, note: `Moved to ${x.name}`, pair });
    add(x, { id: uid(), amount: amt, date: today, note: `Moved from ${g.name}`, pair });
    unpay(x);
    msg = `${fmtG(amt, cur)} moved to ${x.name}`;
  }
  const reached = mv.dir > 0 && !g.open && goalSaved(g) >= g.target && savedBefore < g.target;
  save(); buzz(); render();
  openGoal(g.id);
  undoToast(reached ? `🎉 ${g.name} is fully saved!` : msg, undoLines(lines, paid));
}
// When goals hold more than you have (goal money was spent, or a money in was deleted), you choose
// the goals to take it back from: ticked in order, each gives what it holds until it's covered.
let fx = null; // { cur, picks: [goal ids] }
function openFix(cur) {
  if (!goalsShort(cur)) return;
  fx = { cur, picks: [] };
  openSheet(fixHtml(), null);
}
function fixState() {
  const cur = fx.cur, short = Math.max(0, roundCur(-freeMoney(cur), cur));
  const goals = takeGoals(cur).filter((g) => goalSaved(g) > 0);
  fx.picks = fx.picks.filter((id) => goals.some((g) => g.id === id));
  let need = short;
  const parts = fx.picks.map((id) => { const g = goalById(id), t = roundCur(Math.min(goalSaved(g), need), cur); need = roundCur(need - t, cur); return { g, t }; });
  return { cur, short, goals, parts, need, ok: short > 0 && need <= 0 };
}
const fixHint = (s) => (!s.parts.length ? 'Tap the goals to use.'
  : s.need > 0 ? `Pick goals holding at least ${fmtG(s.short, s.cur)} — ${fmtG(s.need, s.cur)} still to cover.`
  : 'Takes ' + s.parts.filter((p) => p.t > 0).map((p) => `${fmtG(p.t, s.cur)} from ${esc(p.g.name)}`).join(' and ') + '.');
function fixHtml() {
  const s = fixState(), cur = s.cur;
  return sheetHead('Goals hold too much', '<button data-act="close-sheet">Cancel</button>', `<button data-act="fix-save" ${s.ok ? '' : 'disabled'}>Done</button>`) + `
  <div class="sheet-body">
    <div class="blk-warn bad">${glyph('coins')}<div><b>Goals hold ${fmtG(s.short, cur)} more than you have</b><span>Some goal money was spent. Choose which goals to take it out of:</span></div></div>
    <div class="group plain" style="margin-top:8px" id="fx-list">${s.goals.map((g) => `<button class="row field" data-act="fx-pick" data-v="${g.id}">${ic(goalIcon(g).id, goalIcon(g).c, 'sm')}<span style="flex:1;min-width:0">${esc(g.name)}<small class="muted" style="display:block;font-size:12px">has ${fmtG(goalSaved(g), cur)}</small></span><span class="tick ${fx.picks.includes(g.id) ? 'on' : ''}">${glyph('check')}</span></button>`).join('')}</div>
    <p class="hint" id="fx-hint">${fixHint(s)}</p>
    <div class="actions"><button class="btn" data-act="fix-save" ${s.ok ? '' : 'disabled'}>Take it out</button></div>
  </div>`;
}
function syncFix(sh) {
  const s = fixState();
  $$('#fx-list [data-act="fx-pick"]', sh).forEach((b) => $('.tick', b).classList.toggle('on', fx.picks.includes(b.dataset.v)));
  $('#fx-hint', sh).innerHTML = fixHint(s);
  sh.querySelectorAll('[data-act="fix-save"]').forEach((b) => { b.disabled = !s.ok; });
}
function saveFix() {
  const s = fixState();
  if (!s.ok) return;
  const lines = [], touched = [];
  for (const p of s.parts) {
    if (!(p.t > 0)) continue;
    const c = { id: uid(), amount: -p.t, date: todayIso(), note: 'Taken back — the money was spent' };
    p.g.contribs.push(c); lines.push(c);
    touched.push(p.g.name);
  }
  save(); buzz(); closeSheet(); render();
  undoToast(`Taken out of ${touched.join(', ')}`, undoLines(lines, []));
}
// After money leaves your balance, warn if goals now hold more than you have.
function goalsShort(cur) { return S.goals.some((g) => g.currency === cur && goalSaved(g) > 0) && freeMoney(cur) < -0.004; }
// All your money in the chosen currency, split into what each goal holds and what's free. Each goal
// keeps its money in its own currency (so'm or $); a warning shows per currency when goals hold
// more of it than you have.
function allocCard() {
  const cur = UI.cur, total = balanceIn(cur), inGoals = savedInGoalsIn(cur), free = total - inGoals;
  const denom = Math.max(total, inGoals, 1);
  const segs = S.goals.filter((g) => goalSaved(g) > 0)
    .map((g) => `<i style="--c:${goalIcon(g).c};width:${((conv(goalSaved(g), g.currency, cur) / denom) * 100).toFixed(2)}%"></i>`).join('')
    + (free > 0 ? `<i class="free" style="width:${((free / denom) * 100).toFixed(2)}%"></i>` : '');
  const short = ['UZS', 'USD'].filter(goalsShort).map((c) => `<div class="blk-warn bad" style="margin-top:12px">${glyph('coins')}<div><b>Goals hold ${fmt(-freeMoney(c), c)} more than you have in ${c === 'UZS' ? "so'm" : 'dollars'}</b><span>Some goal money was spent. Choose which goals to take it out of.</span><button class="pill-btn" data-act="goals-fix" data-v="${c}" style="margin-top:8px">Fix it</button></div></div>`).join('');
  return `<section class="card alloc">
    <div class="label">All your money</div>
    <div class="al-total num">${fmt(total, cur)}</div>
    <div class="wk-bar al-bar">${segs || '<i class="free" style="width:100%"></i>'}</div>
    <div class="al-legend"><span><i class="g"></i>In goals <b class="num">${fmt(inGoals, cur)}</b></span><span><i class="f"></i>Free <b class="num">${fmt(Math.max(0, free), cur)}</b></span></div>
    ${short}
  </section>`;
}

// ================= Split money in =================
// A part of every "Money in" goes into goals by itself: each goal can take a % of it (goal.auto,
// set in Settings → Split money in). The parts are ordinary goal lines tied to the entry
// (contrib.auto = the entry's id), so editing or deleting the entry changes them too. A goal takes
// nothing once it's full or paid, and never more than is free in its own currency (a $ goal only
// gets dollars you really have). One entry can skip it (noSplit — a refund, money you owe back).
const splitGoals = () => [...S.goals].sort(goalSort).filter((g) => g.auto > 0 && goalOn(g));
const splitTotal = () => S.goals.reduce((a, g) => a + (goalOn(g) ? g.auto || 0 : 0), 0);
// What an entry d ({ id, type, amount, currency }) would put into each goal: [{ g, pct, want, part }]
// (amounts in the goal's currency). Worked out as if the entry's old version and its old parts
// were gone, so it's right for a new entry and for one being changed.
function splitPlan(d) {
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
    const cur = g.currency;
    const want = cur === d.currency ? roundCur((d.amount * g.auto) / 100, cur) : somRate() ? roundCur(conv((d.amount * g.auto) / 100, d.currency, cur), cur) : 0;
    const left = g.open ? Infinity : Math.max(0, g.target - base.get(g) - goalPaid(g));
    const part = roundCur(Math.max(0, Math.min(want, left, free[cur])), cur);
    free[cur] -= part;
    // why it got less than its %: the goal is (now) full, or there was no more free money in its currency
    const why = part >= want ? '' : left <= 0.004 ? 'full' : part >= left - 0.004 ? 'fills' : 'free';
    // (in the entry's currency: exactly the % when nothing was cut, so no rounding crumbs show)
    const inCur = part >= want ? (d.amount * g.auto) / 100 : cur === d.currency ? part : conv(part, cur, d.currency);
    return { g, pct: g.auto, want, part, why, inCur };
  });
}
// Put the plan's parts into the goals (taking out the entry's old ones first). Returns
// { n: goals that got something, sum: in the entry's currency, name: the goal when only one }.
function applySplit(rec, plan) {
  S.goals.forEach((g) => { if (g.contribs.some((c) => c.auto === rec.id)) g.contribs = g.contribs.filter((c) => c.auto !== rec.id); });
  const src = rec.person || (grp(rec.groupId) ? grp(rec.groupId).name : cat('in', rec.category).name);
  let n = 0, sum = 0, name = '';
  for (const p of plan) {
    if (!(p.part > 0)) continue;
    p.g.contribs.push({ id: uid(), amount: p.part, date: rec.date, note: `Auto ${p.pct}% · ${src}`, auto: rec.id });
    n++;
    sum += p.inCur;
    name = p.g.name;
  }
  return { n, sum: roundCur(sum, rec.currency), name };
}
// The box in the "Money in" form: where the money will go, and a switch to skip it this time.
function splitLines(d) {
  if (d.noSplit) return '<span>Nothing goes into goals this time.</span>';
  if (!(d.amount > 0)) return splitGoals().map((g) => `<span>${g.auto}% → ${esc(g.name)}</span>`).join('');
  let used = 0;
  const rows = splitPlan(d).map((p) => {
    used += p.inCur;
    const why = { '': '', full: ' · already full', fills: ' · fills it up', free: p.part > 0 ? ' · all that was free' : ` · no free ${p.g.currency === 'USD' ? 'dollars' : "so'm"}` }[p.why];
    return `<span>${p.pct}% → ${esc(p.g.name)} · <b class="num">${fmt(p.part, p.g.currency)}</b>${why}</span>`;
  });
  return rows.join('') + `<span>${fmt(Math.max(0, d.amount - used), d.currency)} stays free to spend</span>`;
}
const splitBox = (d) => `<div class="blk-warn good split-box">${glyph('split')}<div style="flex:1"><b>Split into your goals</b>
  <div id="split-lines" class="${d.noSplit ? 'off' : ''}">${splitLines(d)}</div>
  <div class="gl-last"><span>Split this money</span><label class="switch"><input type="checkbox" id="tx-split" ${d.noSplit ? '' : 'checked'} aria-label="Split this money into goals"><i></i></label></div></div></div>`;
function syncSplitBox(sh) {
  const box = $('#split-lines', sh);
  if (!box) return;
  box.innerHTML = splitLines(draft);
  box.classList.toggle('off', !!draft.noSplit);
}
// Settings → Split money in: a % for each goal; the bar shows how every 100 that comes in is shared.
function openSplit() { openSheet(splitHtml(), (sh) => syncSplit(sh)); }
function splitHtml() {
  const gs = [...S.goals].sort(goalSort);
  const head = sheetHead('Split money in', '<button data-act="settings">Back</button>', '<button data-act="close-sheet">Done</button>');
  if (!gs.length) {
    return head + `<div class="sheet-body"><section class="card empty"><div class="big">${ic('split', '#FF9500', 'xl')}</div><h3>No goals yet</h3><p>Make a goal first — then choose how much of every money in goes into it by itself.</p><button class="btn" data-act="new-goal">Create a goal</button></section></div>`;
  }
  const open = gs.filter((g) => !g.paid);
  const row = (g) => {
    const gi = goalIcon(g), st = goalStats(g);
    const sub = g.paid ? 'Paid — takes nothing' : g.paused ? 'Paused — takes nothing' : g.open ? 'No limit' : st.left <= 0 ? 'Full — takes nothing now' : `Goal ${fmtG(g.target, g.currency)}`;
    return `<div class="row${goalOn(g) ? '' : ' dim'}">${ic(gi.id, gi.c, 'sm')}<div class="row-main"><div class="row-title">${esc(g.name)}</div><div class="row-sub">${sub}</div></div>
      ${!goalOn(g) ? '' : `<div class="stepper"><button data-act="split-step" data-id="${g.id}" data-v="-2.5" aria-label="Less">${glyph('minus')}</button><b class="num">${g.auto || 0}%</b><button data-act="split-step" data-id="${g.id}" data-v="2.5" aria-label="More">${glyph('plus')}</button></div>`}</div>`;
  };
  return head + `<div class="sheet-body">
    <p class="hint" style="margin:2px 4px 14px">Every time money comes in, these parts go into your goals by themselves. The rest stays free to spend.</p>
    <section class="card">
      <div class="label">Of every ${UI.cur === 'USD' ? '$100' : "100 so'm"} that comes in</div>
      <div class="split still" id="split-bar">${open.map((g) => `<i data-sid="${g.id}" style="background:${goalIcon(g).c}"></i>`).join('')}<i data-sid="free" style="background:var(--in)"></i></div>
      <div class="split-leg" id="split-leg"></div>
    </section>
    <div class="form-label">Goals</div>
    <div class="group">${gs.map(row).join('')}</div>
    <p class="hint">A goal stops taking money when it's full or paid, and a dollar goal only gets dollars you really have. When you add money in, a switch lets you skip the split — for a refund or money you owe back.</p>
  </div>`;
}
// Bring the sheet up to date in place: the bar's parts glide to their new sizes.
function syncSplit(sh) {
  if (!$('#split-bar', sh)) return;
  const total = splitTotal();
  $$('#split-bar i', sh).forEach((i) => {
    const g = goalById(i.dataset.sid), v = i.dataset.sid === 'free' ? 100 - total : (g && g.auto) || 0;
    i.style.width = `${v}%`;
    i.style.minWidth = v ? '' : '0';
  });
  const open = [...S.goals].sort(goalSort).filter((g) => goalOn(g) && g.auto > 0);
  $('#split-leg', sh).innerHTML = open.map((g) => `<div><i style="background:${goalIcon(g).c}"></i>${esc(g.name)}<b class="num">${g.auto}%</b></div>`).join('')
    + `<div><i style="background:var(--in)"></i>Free to spend<b class="num">${100 - total}%</b></div>`;
  $$('.stepper', sh).forEach((st) => {
    const [minus, plus] = $$('button', st), g = goalById(minus.dataset.id), b = $('b', st), v = `${(g && g.auto) || 0}%`;
    if (!g) return;
    if (b.textContent !== v) { b.textContent = v; b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); }
    minus.disabled = !(g.auto > 0);
    plus.disabled = total >= 100;
  });
}
function splitStep(id, v) {
  const g = goalById(id);
  if (!g || !sheet) return;
  const others = splitTotal() - (goalOn(g) ? g.auto || 0 : 0);
  const next = clamp((g.auto || 0) + v, 0, 100 - others);
  if (next === (g.auto || 0)) return;
  if (next) g.auto = next; else delete g.auto;
  save();
  buzz();
  syncSplit(sheet.sh);
  render();
}

// ================= Take it from =================
// A "Money out" comes from free money unless you pick goals: d.from lists the places in the order
// they were tapped ('free' = free money), and each gives what it can until the amount is covered.
// What a goal gives is a goal line tied to the entry (contrib.spent = the entry's id), so editing or
// deleting the entry changes it too. When the picked places can't cover it and a goal still holds
// money, you choose which goal pays the rest — the app never picks one by itself.
const takeGoals = (cur) => [...S.goals].sort(goalSort).filter((g) => g.currency === cur);
function takePlan(d) {
  if (d.type !== 'out' || d.goalSpend || !(d.amount > 0)) return null;
  const cur = d.currency, old = d.id ? S.tx.find((t) => t.id === d.id) : null;
  // (worked out as if the entry's old version, and what it took from goals, were gone)
  let free = freeMoney(cur) - (old ? delta(old, cur) : 0);
  const has = new Map();
  for (const g of takeGoals(cur)) {
    const mine = d.id ? g.contribs.reduce((a, c) => a + (c.spent === d.id ? c.amount : 0), 0) : 0;
    free += mine;
    has.set(g.id, Math.max(0, roundCur(goalSaved(g) - mine, cur)));
  }
  has.set('free', Math.max(0, roundCur(free, cur)));
  const from = (d.from || []).filter((id) => has.has(id));
  if (!from.length) from.push('free');
  let need = roundCur(d.amount, cur);
  const parts = from.map((id) => { const part = roundCur(Math.min(need, has.get(id)), cur); need = roundCur(need - part, cur); return { id, g: id === 'free' ? null : goalById(id), part }; });
  const more = [...has.keys()].filter((id) => id !== 'free' && !from.includes(id) && has.get(id) > 0);
  return { from, parts, has, short: need, blocked: need > 0 && more.length > 0 };
}
// Put the goal parts into the goals (taking out the entry's old ones first). Returns a note for the toast.
function applyTake(rec, take) {
  S.goals.forEach((g) => { if (g.contribs.some((c) => c.spent === rec.id)) g.contribs = g.contribs.filter((c) => c.spent !== rec.id); });
  if (!take) return '';
  const what = rec.person || cat('out', rec.category).name, used = [];
  for (const p of take.parts) {
    if (!p.g || !(p.part > 0)) continue;
    p.g.contribs.push({ id: uid(), amount: -p.part, date: rec.date, note: `Spent — ${what}`, spent: rec.id });
    used.push(`${fmt(p.part, rec.currency)} from ${p.g.name}`);
  }
  return used.length ? ` — ${used.join(', ')}` : '';
}
// The "Take it from" row in the Money out form: free money and the goals holding money.
function takeRow(d) {
  const goals = takeGoals(d.currency).filter((g) => goalSaved(g) > 0 || d.from.includes(g.id));
  if (!goals.length) return '';
  const p = takePlan(d), from = p ? p.from : d.from;
  const has = (id) => (p ? p.has.get(id) : id === 'free' ? Math.max(0, freeMoney(d.currency)) : goalSaved(goalById(id)));
  const chip = (id, name, c) => `<button class="${from.includes(id) ? 'on' : ''}" data-act="take" data-v="${id}" style="--c:${c}"><i></i>${esc(name)}<small class="num">${compact(has(id), d.currency)}</small></button>`;
  return `<div class="form-label">Comes out of</div>
    <div class="grp-pick take" id="take">${chip('free', 'Free money', 'var(--in)')}${goals.map((g) => chip(g.id, g.name, goalIcon(g).c)).join('')}</div>
    <p class="hint take-hint" id="take-hint">${takeHint(d, p)}</p>`;
}
function takeHint(d, p) {
  if (!p) return 'Free money unless you tap a goal.';
  const cur = d.currency, name = (x) => (x.g ? esc(x.g.name) : 'free money');
  const used = p.parts.filter((x) => x.part > 0);
  if (p.blocked) {
    const have = used.reduce((a, x) => a + x.part, 0);
    const who = p.from.length === 1 ? `${p.from[0] === 'free' ? 'Free money' : esc(goalById(p.from[0]).name)} has` : 'These have';
    return `<b class="warn-t">${who} only ${fmt(have, cur)}</b> — tap a goal to take the other ${fmt(p.short, cur)} from it.`;
  }
  if (p.short > 0) return `<b class="warn-t">That's ${fmt(p.short, cur)} more than you have.</b>`;
  if (used.length === 1 && !used[0].g) return 'From free money.';
  return 'Takes ' + used.map((x) => `${fmt(x.part, cur)} from ${name(x)}`).join(' and ') + '.';
}
function syncTake(sh) {
  const box = $('#take', sh);
  if (!box) return;
  const p = takePlan(draft), from = p ? p.from : draft.from;
  $$('button', box).forEach((b) => b.classList.toggle('on', from.includes(b.dataset.v)));
  $('#take-hint', sh).innerHTML = takeHint(draft, p);
}

// ================= Monthly report =================
let rep = { ym: null, cur: 'UZS' };
function reportData(ym, cur) {
  const [from, to] = ymRange(ym);
  const prevYm = ymShift(ym, -1);
  const [pf, pt] = ymRange(prevYm);
  const t = totals(cur, from, to), p = totals(cur, pf, pt);
  const txs = S.tx.filter((x) => x.type !== 'transfer' && x.date >= from && x.date < to);
  const outs = txs.filter((x) => x.type === 'out').sort((a, b) => conv(b.amount, b.currency, cur) - conv(a.amount, a.currency, cur));
  const change = (now, before) => (before > 0 ? Math.round(((now - before) / before) * 100) : null);
  // What was put aside that month: only money that came into the goal from free money or a money in (audit B24) — not moves
  // between goals (pair), not payments or spending from it (txId, spent), not money taken back out
  const saved = (c) => c.amount > 0 && !c.pair && !c.txId && !c.spent;
  const goalsMonth = S.goals.map((g) => ({ g, added: g.contribs.filter((c) => c.date >= from && c.date < to && saved(c)).reduce((a, c) => a + c.amount, 0) })).filter((x) => x.added > 0);
  return {
    ym, cur, prevYm, from, to, t, p,
    net: t.in - t.out,
    kept: t.in > 0 ? Math.round(((t.in - t.out) / t.in) * 100) : null,
    inChange: change(t.in, p.in), outChange: change(t.out, p.out),
    spend: breakdown('out', cur, from, to),
    people: breakdown('in', cur, from, to),
    biggest: outs[0] || null,
    count: txs.length,
    goalsMonth,
    lessons: S.groups.length ? groupsMonthSummary(ym) : null,
  };
}
function openReport(ym) {
  rep.ym = ym;
  rep.cur = usesCur(UI.cur) ? UI.cur : 'UZS';
  if (ym === ymShift(ymNow(), -1)) { S.settings.reportSeen = ym; save(); }
  openSheet(reportHtml(), null);
}
function changeLine(pct, word, prevLabel) {
  if (pct === null) return `No ${word === 'spent' ? 'spending' : 'income'} in ${prevLabel} to compare with.`;
  if (pct === 0) return `You ${word} the same as in ${prevLabel}.`;
  return `You ${word} <b>${Math.abs(pct)}% ${pct > 0 ? 'more' : 'less'}</b> than in ${prevLabel}.`;
}
function reportHtml() {
  const r = reportData(rep.ym, rep.cur), cur = r.cur;
  const prevLabel = MONTHS[parseD(r.prevYm + '-01').getMonth()];
  const both = usesCur('UZS') && usesCur('USD');
  const bars = (arr, type) => {
    if (!arr.length) return '<p class="card-sub" style="margin:8px 0 0">Nothing this month.</p>';
    const max = arr[0].v, total = arr.reduce((a, x) => a + x.v, 0);
    return arr.slice(0, 5).map((x) => `<div class="brk">${x.tile || brkTile(x)}<div class="brk-main"><div class="brk-top"><span class="n">${esc(x.name)}</span><span class="a num">${fmt(x.v, cur)}</span></div><div class="brk-bar"><i class="${type}" style="width:${Math.max(1.5, (x.v / max) * 80).toFixed(1)}%;${x.bar ? `background:${x.bar}` : ''}"></i><span>${Math.round((x.v / total) * 100)}%</span></div></div></div>`).join('');
  };
  return sheetHead('', '', '<button data-act="close-sheet">Done</button>') + `
  <div class="sheet-body">
    <div class="rep-hero">
      <div class="rep-eyebrow">Monthly report</div>
      <div class="rep-title">${ymLabel(r.ym)}</div>
      <div class="rep-label">Left over</div>
      <div class="rep-big num">${fmt(r.net, cur, { sign: true })}</div>
      <div class="rep-sub">${r.kept !== null ? (r.kept >= 0 ? `You kept ${r.kept}% of what came in` : 'You spent more than came in') : 'No money came in this month'}</div>
    </div>
    <div class="period-nav" style="margin:14px 0 4px">
      <button class="icon-btn" data-act="rep-month" data-v="-1" aria-label="Previous month">${I.left}</button>
      ${both ? `<div class="seg sm" style="width:130px">${segButtons('rep-cur', curItems, cur)}</div>` : `<div class="pn-title" style="font-size:15px">${ymLabel(r.ym)}</div>`}
      <button class="icon-btn" data-act="rep-month" data-v="1" aria-label="Next month" ${r.ym >= ymNow() ? 'disabled' : ''}>${I.right}</button>
    </div>
    <section class="card" style="margin-top:10px">
      <div class="sl-row"><span class="sl-label"><span class="key in"></span>Money in</span><b class="num">${fmt(r.t.in, cur)}</b></div>
      <div class="sl-row"><span class="sl-label"><span class="key out"></span>Money out</span><b class="num">${fmt(r.t.out, cur)}</b></div>
      <div class="rate-line">${changeLine(r.inChange, 'earned', prevLabel)}<br>${changeLine(r.outChange, 'spent', prevLabel)}</div>
    </section>
    ${r.lessons && r.lessons.students ? `<section class="card" style="margin-top:12px"><div class="card-title">Lessons</div><div class="card-sub">${r.lessons.paid} of ${r.lessons.students} students paid for ${MONTHS[parseD(r.ym + '-01').getMonth()]}${r.lessons.expected ? ` · ${fmt(r.lessons.collected, r.lessons.cur)} of ${fmt(r.lessons.expected, r.lessons.cur)}` : ''}</div><div class="meter"><i style="width:${Math.min(100, (r.lessons.paid / r.lessons.students) * 100).toFixed(1)}%"></i></div></section>` : ''}
    <section class="card" style="margin-top:12px"><div class="card-title">Where the money went</div>${bars(r.spend, 'out')}</section>
    <section class="card" style="margin-top:12px"><div class="card-title">Where the money came from</div>${bars(r.people, 'in')}</section>
    <section class="card" style="margin-top:12px">
      <div class="card-title">Highlights</div>
      <div class="rep-hl">
        <div><span>Entries</span><b class="num">${r.count}</b></div>
        <div><span>Biggest expense</span><b class="num">${r.biggest ? fmt(conv(r.biggest.amount, r.biggest.currency, cur), cur) : '—'}</b>${r.biggest ? `<small>${esc(r.biggest.person || cat('out', r.biggest.category).name)} · ${shortDate(r.biggest.date)}</small>` : ''}</div>
        ${r.goalsMonth.map((x) => `<div><span>Saved for ${esc(x.g.name)}</span><b class="num">${fmt(conv(x.added, x.g.currency, cur), cur, { sign: true })}</b></div>`).join('')}
      </div>
    </section>
    <div class="actions">
      <button class="btn" data-act="rep-share">${glyph('share')} Share as picture</button>
    </div>
  </div>`;
}

// Draws the report as a 1080-wide picture (up to 1080×1342 — good for Telegram or Instagram).
function glyphImage(g, size) {
  return new Promise((resolve) => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${(G[g] || '').replace(/class="f"/g, 'fill="#fff" stroke="none"')}</svg>`;
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  });
}
function loadImage(src) {
  return new Promise((resolve) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = () => resolve(null); i.src = src; });
}
async function drawReportPicture(r) {
  try { await Promise.all(['500 30px Inter', '600 30px Inter', '700 30px Inter', '800 30px Inter'].map((f) => document.fonts.load(f))); } catch (e) { /* system font */ }
  const rowsN = Math.min(4, r.spend.length);
  const W = 1080, H = 808 + 104 + Math.max(1, rowsN) * 80 + 110, F = 'Inter, system-ui, sans-serif';
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const x = cv.getContext('2d');
  const rr = (X, Y, w, h, rad, fill) => { x.beginPath(); x.roundRect(X, Y, w, h, rad); x.fillStyle = fill; x.fill(); };
  const text = (s, X, Y, font, color, align = 'left', maxW) => {
    x.font = font; x.fillStyle = color; x.textAlign = align; x.textBaseline = 'alphabetic';
    if (maxW) { let size = parseInt(font.match(/(\d+)px/)[1], 10); while (x.measureText(s).width > maxW && size > 20) { size -= 2; x.font = font.replace(/\d+px/, size + 'px'); } }
    x.fillText(s, X, Y);
  };
  const plain = (s) => s.replace(/ /g, ' ');
  const cur = r.cur;
  x.fillStyle = '#F2F2F7'; x.fillRect(0, 0, W, H);

  // Hero
  const grad = x.createLinearGradient(48, 48, 1032, 560);
  grad.addColorStop(0, '#34C759'); grad.addColorStop(0.55, '#248A3D'); grad.addColorStop(1, '#0C817B');
  rr(48, 48, 984, 470, 56, grad);
  const glow = x.createRadialGradient(220, 110, 0, 220, 110, 620);
  glow.addColorStop(0, 'rgba(255,255,255,.28)'); glow.addColorStop(1, 'rgba(255,255,255,0)');
  rr(48, 48, 984, 470, 56, glow);
  x.save(); x.letterSpacing = '4px'; text('MONTHLY REPORT', 104, 134, `700 28px ${F}`, 'rgba(255,255,255,.85)'); x.restore();
  text(ymLabel(r.ym), 104, 214, `800 74px ${F}`, '#fff', 'left', 760);
  text('Left over', 104, 310, `600 34px ${F}`, 'rgba(255,255,255,.85)');
  text(plain(fmt(r.net, cur, { sign: true })), 104, 415, `800 98px ${F}`, '#fff', 'left', 880);
  text(r.kept !== null ? (r.kept >= 0 ? `You kept ${r.kept}% of what came in` : 'You spent more than came in') : 'No money came in this month', 104, 478, `500 32px ${F}`, 'rgba(255,255,255,.92)', 'left', 880);
  const icon = await loadImage('icons/icon-192.png');
  if (icon) { x.save(); x.beginPath(); x.roundRect(916, 92, 76, 76, 20); x.clip(); x.drawImage(icon, 916, 92, 76, 76); x.restore(); }

  // In / out
  rr(48, 550, 984, 226, 44, '#FFFFFF');
  const col = (X, dot, label, val, pct, word) => {
    x.beginPath(); x.roundRect(X, 598, 16, 16, 4); x.fillStyle = dot; x.fill();
    text(label, X + 28, 614, `600 30px ${F}`, '#6C6C70');
    text(plain(fmt(val, cur)), X, 694, `800 52px ${F}`, '#000', 'left', 400);
    text(pct === null ? '—' : `${pct > 0 ? '▲' : pct < 0 ? '▼' : '='} ${Math.abs(pct)}% vs ${MON[parseD(r.prevYm + '-01').getMonth()]}`, X, 746, `500 28px ${F}`, '#8E8E93');
  };
  col(104, '#34C759', 'Money in', r.t.in, r.inChange);
  col(582, '#FF3B30', 'Money out', r.t.out, r.outChange);
  x.fillStyle = '#E5E5EA'; x.fillRect(540, 594, 2, 160);

  // Where the money went
  const rows = r.spend.slice(0, 4);
  const cardH = 104 + Math.max(1, rows.length) * 80;
  rr(48, 808, 984, cardH, 44, '#FFFFFF');
  text('Where the money went', 104, 872, `700 36px ${F}`, '#000');
  if (!rows.length) text('No spending this month 🎉', 104, 946, `500 30px ${F}`, '#6C6C70');
  const max = rows.length ? rows[0].v : 1, total = r.spend.reduce((a, s) => a + s.v, 0) || 1;
  for (let i = 0; i < rows.length; i++) {
    const s = rows[i], Y = 912 + i * 80;
    const tg = x.createLinearGradient(0, Y, 0, Y + 56);
    tg.addColorStop(0, s.c); tg.addColorStop(1, s.c);
    rr(104, Y, 56, 56, 16, tg);
    x.fillStyle = 'rgba(255,255,255,.22)'; x.beginPath(); x.roundRect(104, Y, 56, 28, [16, 16, 0, 0]); x.fill();
    if (s.g) { const gi = await glyphImage(s.g, 34); if (gi) x.drawImage(gi, 115, Y + 11, 34, 34); }
    else text('•••', 132, Y + 38, `700 22px ${F}`, '#fff', 'center');
    text(s.name, 184, Y + 26, `600 30px ${F}`, '#000', 'left', 460);
    text(plain(fmt(s.v, cur)), 976, Y + 26, `700 30px ${F}`, '#000', 'right');
    x.fillStyle = '#F2F2F7'; x.beginPath(); x.roundRect(184, Y + 42, 640, 12, 6); x.fill();
    x.fillStyle = s.c; x.beginPath(); x.roundRect(184, Y + 42, Math.max(12, (s.v / max) * 640), 12, 6); x.fill();
    text(`${Math.round((s.v / total) * 100)}%`, 976, Y + 54, `500 26px ${F}`, '#8E8E93', 'right');
  }
  text('Made with Budget', W / 2, H - 48, `500 26px ${F}`, '#8E8E93', 'center');
  return new Promise((resolve) => cv.toBlob(resolve, 'image/png'));
}
async function shareReport() {
  const r = reportData(rep.ym, rep.cur);
  const blob = await drawReportPicture(r);
  if (!blob) { toast('Could not make the picture'); return; }
  const name = `budget-report-${r.ym}.png`;
  const file = new File([blob], name, { type: 'image/png' });
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: `${ymLabel(r.ym)} report` }); return; }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
  toast('Picture saved to Downloads');
}

// ================= Settings =================
const canShareFiles = (() => {
  try { return !!(navigator.canShare && navigator.canShare({ files: [new File(['x'], 'x.txt', { type: 'text/plain' })] })); } catch (e) { return false; }
})();
function openSettings() { openSheet(settingsHtml(), mountSettings); }
function settingsHtml() {
  const s = S.settings;
  const lb = s.lastBackup;
  const ago = lb ? (() => { const d = Math.floor((Date.now() - lb) / 864e5); return d === 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`; })() : 'never';
  const action = (act, label, color = 'var(--accent)', extra = '') => `<button class="row field" data-act="${act}" ${extra}><span style="flex:1;color:${color}">${label}</span></button>`;
  const navRow = (act, v, icon, title, sub) => `<button class="row" data-act="${act}" data-v="${v}">${icon}<div class="row-main"><div class="row-title">${title}</div>${sub ? `<div class="row-sub">${sub}</div>` : ''}</div>${I.chev}</button>`;
  return sheetHead('Settings', '', '<button data-act="close-sheet">Done</button>') + `
  <div class="sheet-body">
    ${acctSettingsHtml()}
    <div class="form-label">Accounts</div>
    <div class="group">
      ${S.accounts.map((a) => `<button class="row" data-act="edit-account" data-id="${a.id}">${accIc(a, 'sm')}<div class="row-main"><div class="row-title">${esc(a.name)}</div><div class="row-sub num">${a.closed ? 'Closed · entries kept in History' : `${fmt(accBalance(a.id, 'UZS'), 'UZS')} · ${fmt(accBalance(a.id, 'USD'), 'USD')}`}</div></div>${I.chev}</button>`).join('')}
      <button class="row" data-act="new-account"><span class="ic sm" style="--c:var(--accent)">${glyph('plus')}</span><div class="row-main" style="color:var(--accent);font-weight:500">Add account</div></button>
    </div>

    <div class="form-label">Organise</div>
    <div class="group">
      ${navRow('open-cats', 'in', ic('coins', '#34C759', 'sm'), 'Money in categories', `${S.cats.in.length} categories`)}
      ${navRow('open-cats', 'out', ic('cart', '#FF9500', 'sm'), 'Money out categories', `${S.cats.out.length} categories`)}
      ${navRow('groups-view', '', ic('users', '#007AFF', 'sm'), 'Groups', S.groups.length ? plural(S.groups.length, 'group') : 'Your classes and who paid')}
      ${navRow('split', '', ic('split', '#FF9500', 'sm'), 'Split money in', splitTotal() ? `${splitTotal()}% of every money in goes to ${plural(splitGoals().length, 'goal')}` : 'Send a part of every money in to your goals')}
    </div>

    <div class="form-label">Show amounts in</div>
    <div class="seg full">${segButtons('set-cur', curItems, s.currency)}</div>
    <p class="hint">Everything — the total, months, charts, history, goals — is shown in this currency: so'm and dollars are added together at the dollar rate below. Your entries keep the currency you wrote them in. You can also switch at the top of Overview and Stats.</p>

    <div class="form-label">Exchange rate</div>
    <div class="group plain" id="rate-box">${rateBoxHtml()}</div>
    <p class="hint">Used to add so'm and dollars together in the currency you chose above — your entries themselves are never changed. With Automatic on, the app takes the official rate of the Central Bank of Uzbekistan by itself (it changes once a day) and checks again every hour while it's open.</p>

    <div class="form-label">Look</div>
    <div class="seg full">${segButtons('set-look', [['normal', 'Normal'], ['glass', 'Glass']], lookGet())}</div>

    <div class="form-label">Privacy</div>
    <div class="group plain">
      <div class="row field"><span style="flex:1">Passcode lock</span><label class="switch"><input type="checkbox" id="pin-toggle" ${s.pin ? 'checked' : ''} aria-label="Passcode lock"><i></i></label></div>
      ${s.pin ? action('change-pin', 'Change passcode') : ''}
    </div>
    <p class="hint">Asks for a 4-digit code when you open the app. Everything you enter is stored only on this phone — nothing is sent anywhere (the app only asks the bank for the dollar rate). <span id="persist-note"></span></p>

    <div class="form-label">Backup</div>
    <div class="group plain">
      ${action('export', 'Save backup file')}
      ${canShareFiles ? action('share-backup', 'Send backup to… (Telegram, Drive)') : ''}
      ${action('import', 'Restore from a backup file')}
      <button class="row field" data-act="copies"><span style="flex:1;color:var(--accent)">Automatic copies on this phone</span>${I.chev}</button>
    </div>
    <p class="hint">Last backup: <b>${ago}</b>. The app also keeps an automatic copy on this phone every day. But if the phone is lost or its browser data is cleared, only a backup file kept somewhere else (Telegram, Drive) brings your entries back.</p>

    <div class="form-label">Data</div>
    <div class="group plain">
      ${hasDemo() ? action('clear-demo', 'Remove demo data') : action('load-demo', 'Load demo data')}
      ${action('erase', 'Erase all data', 'var(--danger)')}
    </div>
    <p class="hint" style="text-align:center;margin-top:28px">${S.tx.length} entries · ${S.accounts.length} accounts · ${S.groups.length} groups · ${S.goals.length} goals<br>Budget · version ${APP_VERSION} · updated 14 Dec 2026</p>
  </div>`;
}
function mountSettings(sh) {
  bindRateBox(sh);
  blurOnEnter(sh);
  $('#pin-toggle', sh).addEventListener('change', (e) => {
    if (e.target.checked) {
      setPinFlow((ok) => { e.target.checked = ok; if (ok) { toast('Passcode is on'); refreshSheet(settingsHtml(), mountSettings); } });
    } else {
      S.settings.pin = null; save(); toast('Passcode is off');
      refreshSheet(settingsHtml(), mountSettings);
    }
  });
  if (navigator.storage && navigator.storage.persisted) {
    navigator.storage.persisted().then((p) => {
      const el = $('#persist-note', sh);
      if (el) el.textContent = p ? 'Chrome has marked this data as protected from automatic clean-up ✓' : '';
    }).catch(() => {});
  }
}
// Normal or Glass look: kept on this phone only (a choice about the screen, not about the money)
function lookGet() { try { return localStorage.getItem('budget-look') === 'glass' ? 'glass' : 'normal'; } catch (e) { return 'normal'; } }
function applyLook() { document.documentElement.classList.toggle('glass', lookGet() === 'glass'); }
// 13 Dec 2026 (audit D10, his rule of 9 Dec): Budget is ALWAYS light; the phone's dark mode never changes it, and the switch is gone
function applyTheme() {
  if (S.settings.theme !== 'light') S.settings.theme = 'light';
  document.documentElement.setAttribute('data-theme', 'light');
  const dark = false;
  $('meta[name="theme-color"]').setAttribute('content', dark ? '#13120F' : '#F5F1E6');
}

// ================= Backup =================
// (with the screenshots kept with entries, so a restore brings them back too)
async function backupText() {
  const data = JSON.parse(JSON.stringify(S));
  data.settings.pin = null;
  let pics = {};
  try { pics = await picsForBackup(S.tx); } catch (e) { /* the money data matters most */ }
  return JSON.stringify({ app: 'budget', version: APP_VERSION, exportedAt: new Date().toISOString(), data, pics, diary: typeof dLog === 'function' ? dLog() : [] });
}
function markBackedUp() { S.settings.lastBackup = Date.now(); save(); render(); if (sheet) refreshSheet(settingsHtml(), mountSettings); }
async function exportBackup() {
  const url = URL.createObjectURL(new Blob([await backupText()], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `budget-backup-${todayIso()}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
  markBackedUp();
  toast('Backup saved to Downloads');
}
async function shareBackup() {
  const file = new File([await backupText()], `budget-backup-${todayIso()}.txt`, { type: 'text/plain' });
  try {
    await navigator.share({ files: [file], title: 'Budget backup' });
    markBackedUp();
    toast('Backup sent');
  } catch (e) {
    if (e && e.name !== 'AbortError') toast('Could not share the file');
  }
}
async function importBackupFile(f) {
  let obj;
  try { obj = JSON.parse(await f.text()); } catch (err) { toast('That file is not a Budget backup'); return; }
  const data = obj && obj.data ? obj.data : obj;
  if (!data || !Array.isArray(data.tx)) { toast('That file is not a Budget backup'); return; }
  const n = normalize(data);
  const when = obj.exportedAt ? ` from ${medDate(iso(new Date(obj.exportedAt)))}` : '';
  const ok = await ask({ title: `Restore backup${when}?`, msg: `It has ${n.tx.length} entries, ${n.accounts.length} accounts, ${n.groups.length} groups and ${n.goals.length} goals. Everything currently in the app will be replaced.`, ok: 'Restore', destructive: true });
  if (!ok) return;
  await keepCopy('before', 'Before a restore');
  await picsFromBackup(obj.pics);
  if (Array.isArray(obj.diary)) { try { localStorage.setItem('budget-diary', JSON.stringify(obj.diary.slice(-2000))); } catch (e) { /* full */ } }
  n.settings.pin = S.settings.pin;
  if (!data.schedule) n.schedule = S.schedule; // older backups have no schedule — keep the current one
  S = n;
  BR.replaced(); // Teacher's lesson days are kept (never marked gone by an old backup)
  save(); applyTheme();
  UI.cur = S.settings.currency;
  UI.hAcc = 'all'; UI.hGroup = 'all';
  closeSheet(); render();
  toast('Backup restored');
}

// ================= Automatic copies (keep.js) =================
const copyWhen = (c) => { const d = new Date(c.at); return `${dayLabel(iso(d))}, ${pad2(d.getHours())}:${pad2(d.getMinutes())}`; };
const entriesText = (n) => `${n} ${n === 1 ? 'entry' : 'entries'}`;
let copies = [];
async function openCopies() {
  try { await keepCopy('day'); copies = await copyList(); } catch (e) { copies = []; }
  openSheet(copiesHtml(), null);
}
function copiesHtml() {
  const rows = copies.map((c) => `<button class="row" data-act="copy-open" data-id="${esc(c.key)}">${c.why === 'day' ? ic('calendar', '#007AFF', 'sm') : ic('shield', '#FF9500', 'sm')}
    <div class="row-main"><div class="row-title">${copyWhen(c)}</div><div class="row-sub">${[c.note, entriesText(c.n || 0), c.goals ? plural(c.goals, 'goal') : ''].filter(Boolean).join(' · ')}</div></div>${I.chev}</button>`).join('');
  return sheetHead('Automatic copies', '<button data-act="settings">Back</button>', '<button data-act="close-sheet">Done</button>') + `
  <div class="sheet-body">
    <p class="hint" style="margin:2px 4px 14px">Once a day — and just before a backup is restored or data is erased — the app saves a copy of everything on this phone. Copies are kept for 2 weeks, plus one a month for a year. Tap one to go back to it.</p>
    ${copies.length ? `<div class="group">${rows}</div>` : `<section class="card empty"><div class="big">${ic('shield', '#34C759', 'xl')}</div><h3>No copies yet</h3><p>The first one is saved as soon as there is something to keep.</p></section>`}
  </div>`;
}
async function restoreCopy(key) {
  const c = copies.find((x) => x.key === key);
  let d = null;
  try { d = normalize(JSON.parse(await copyJson(key))); } catch (e) { /* missing or damaged */ }
  if (!c || !d) { toast("That copy couldn't be read"); return; }
  const ok = await ask({ title: `Go back to ${copyWhen(c)}?`, msg: `The app will hold what it held then: ${entriesText(d.tx.length)}, ${plural(d.goals.length, 'goal')}. What's in the app now is saved as a copy first, so you can come back to it.`, ok: 'Go back' });
  if (!ok) return;
  await keepCopy('before', 'Before going back');
  d.settings.pin = S.settings.pin;
  S = d;
  BR.replaced(); // Teacher's lesson days are kept (never marked gone by an older copy)
  save(); applyTheme();
  UI.cur = S.settings.currency; UI.hAcc = 'all'; UI.hGroup = 'all';
  closeSheet(); render();
  toast(`Back to ${copyWhen(c)}`);
}

// ================= Demo data =================
function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function makeDemo() {
  const R = rng(7), tx = [], now = new Date(), t0 = todayIso();
  const open = openAccs();
  const cash = (open.find((a) => a.kind === 'cash') || open[0]).id;
  const card = (open.find((a) => a.kind === 'card' && a.id !== cash) || open.find((a) => a.id !== cash) || open[0]).id;
  const catId = (type, id) => (S.cats[type].some((c) => c.id === id) ? id : OTHER_CAT[type]);
  const rnd = (x, step) => Math.round(x / step) * step;
  const add = (type, amount, currency, date, person, category, account, note = '') => {
    if (date > t0) return;
    tx.push({ id: uid(), type, amount, currency, account, date, person, category: catId(type, category), note, createdAt: Date.now() - tx.length, demo: true });
  };
  const move = (amount, currency, from, to, date, toAmount, toCurrency, note = '') => {
    if (date > t0) return;
    tx.push({ id: uid(), type: 'transfer', amount, currency, account: from, toAccount: to, toAmount: toAmount || amount, toCurrency: toCurrency || currency, date, note, createdAt: Date.now() - tx.length, demo: true });
  };
  for (let k = 4; k >= 0; k--) {
    const y = now.getFullYear(), m = now.getMonth() - k;
    const D = (day) => iso(new Date(y, m, day));
    if (k === 4) add('in', 2000000, 'UZS', D(1), '', 'other_in', cash, 'Cash I already had');
    add('in', 6500000, 'UZS', D(5), 'Employer', 'salary', card, 'Monthly salary');
    move(1000000, 'UZS', card, cash, D(6), 0, '', 'ATM');
    add('in', rnd(900000 + R() * 900000, 50000), 'UZS', D(18), 'Private lessons', 'sidework', cash);
    if (k % 2 === 0) add('in', rnd(300000 + R() * 500000, 100000), 'UZS', D(12), 'Mom', 'family', cash);
    if (k % 2 === 1) add('in', rnd(100 + R() * 150, 10), 'USD', D(22), 'Online client', 'sidework', card, 'Translation job');
    if (k === 2) { add('in', 150, 'USD', D(3), 'Uncle Rustam', 'gift', cash, 'Birthday'); move(100, 'USD', cash, cash, D(24), 1270000, 'UZS', 'Exchange office'); }
    add('out', 1800000, 'UZS', D(2), 'Landlord', 'home', card, 'Rent');
    add('out', rnd(380000 + R() * 150000, 1000), 'UZS', D(10), '', 'bills', card, 'Gas, water, electricity');
    add('out', 99000, 'UZS', D(8), 'Mobile operator', 'phone', card);
    for (let w = 0; w < 4; w++) add('out', rnd(280000 + R() * 320000, 1000), 'UZS', D(3 + w * 7), 'Supermarket', 'groceries', w % 2 ? cash : card);
    for (let j = 0; j < 6; j++) add('out', rnd(15000 + R() * 45000, 1000), 'UZS', D(2 + Math.floor(R() * 26)), 'Taxi', 'transport', cash);
    for (let j = 0; j < 3; j++) add('out', rnd(90000 + R() * 220000, 1000), 'UZS', D(4 + Math.floor(R() * 24)), 'Café', 'eating', card);
    if (R() > 0.45) add('out', rnd(250000 + R() * 500000, 10000), 'UZS', D(15 + Math.floor(R() * 10)), '', 'clothes', card, 'Shoes');
    if (R() > 0.5) add('out', rnd(60000 + R() * 150000, 1000), 'UZS', D(1 + Math.floor(R() * 27)), 'Pharmacy', 'health', cash);
    if (R() > 0.4) add('out', rnd(100000 + R() * 200000, 1000), 'UZS', D(20 + Math.floor(R() * 7)), 'Cinema', 'fun', card);
    if (k % 2 === 0) add('out', rnd(20 + R() * 40, 1), 'USD', D(25), 'Online course', 'education', card);
  }
  const goals = [
    { id: uid(), name: 'New phone', icon: 'phone', target: 7000000, currency: 'UZS', deadline: iso(new Date(now.getFullYear(), now.getMonth() + 4, 0)), start: iso(addDays(now, -60)), createdAt: Date.now(), demo: true,
      contribs: [{ id: uid(), amount: 1500000, date: iso(addDays(now, -50)) }, { id: uid(), amount: 1200000, date: iso(addDays(now, -20)) }] },
    { id: uid(), name: 'Summer trip', icon: 'plane', target: 800, currency: 'USD', deadline: iso(new Date(now.getFullYear() + 1, 5, 1)), start: iso(addDays(now, -30)), createdAt: Date.now(), demo: true,
      contribs: [{ id: uid(), amount: 120, date: iso(addDays(now, -25)) }] },
  ];
  return { tx, goals };
}

// ================= Actions =================
Object.assign(ACTIONS, {
  add: () => openTx(),
  settings: () => openSettings(),
  range: (a, v) => { UI.range = v; render(); },
  hview: (a, v) => { const d = segDir(a); UI.hView = v; renderSub(a, d); },
  'cal-day': (a, v) => { UI.calDay = v; render(); },
  'cal-month': (a, v) => { const ym = ymShift(UI.calYm, Number(v)); UI.calYm = ym; UI.calDay = calPick(ym); render(); pagerIn(Number(v)); },
  'cal-mode': (a, v) => { if ((S.settings.calMode || 'money') === v) return; S.settings.calMode = v; save(); UI.calFade = true; render(); },
  'cal-year': (a, v) => { UI.calYear = Number(v); UI.calFade = true; render(); },
  'cal-yshift': (a, v) => { const y = UI.calYear + Number(v); if (y < 1990 || y > 2099) return; UI.calYear = y; render(); pagerIn(Number(v)); },
  'cal-open': (a, v) => { UI.calYear = null; UI.calYm = v; UI.calDay = calPick(v); render(); const p = $('#calpg .cal'); if (p && !reduceMotion()) p.classList.add('cal-zoom-in'); },
  'cal-today': () => {
    const dir = UI.calYear != null ? Math.sign(new Date().getFullYear() - UI.calYear) : (UI.calYm < ymNow() ? 1 : -1);
    UI.calYear = null; UI.calYm = ymNow(); UI.calDay = todayIso(); render(); pagerIn(dir);
  },
  again: (a, v, id) => {
    const t = S.tx.find((x) => x.id === id);
    if (!t) return;
    Object.assign(draft, { amount: t.amount, currency: t.currency, category: t.category, person: t.person || '', note: t.person ? draft.note : t.note || '', account: isOpenAcc(t.account) ? t.account : draft.account });
    buzz();
    refreshSheet(txHtml(), mountTx);
  },
  htype: (a, v) => { const d = segDir(a); UI.hType = v; UI.hLimit = HIST_PAGE; renderSub(a, d); },
  hfilter: () => { UI.hFilter = !UI.hFilter; render(); },
  hcur: (a, v) => { UI.hCur = UI.hCur === v ? 'all' : v; UI.hLimit = HIST_PAGE; render(); },
  hacc: (a, v) => { UI.hAcc = UI.hAcc === v ? 'all' : v; UI.hLimit = HIST_PAGE; render(); },
  hgroup: (a, v) => { UI.hGroup = UI.hGroup === v ? 'all' : v; UI.hLimit = HIST_PAGE; render(); },
  more: () => { UI.hLimit += HIST_PAGE; moreHistory(); },
  period: (a, v) => { const d = segDir(a); UI.period = v; UI.offset = 0; renderSub(a, d); },
  shift: (a, v) => { const o = Math.min(0, UI.offset + Number(v)); if (o === UI.offset) return; UI.offset = o; render(); pagerIn(Number(v)); },
  'cat-entries': (a, v) => openCatEntries(v),

  // entries
  'edit-tx': (a, v, id) => {
    // Opened from inside a group or account sheet? Come back to it after saving.
    const b = a.closest('[data-back]');
    const back = !b ? null : b.dataset.back === 'group' ? backToGroup() : (() => { const x = accId; return () => openAccount(x); })();
    openTx(id, back ? { back } : {});
  },
  'new-transfer': () => openTx(null, { type: 'transfer' }),
  'tx-cancel': () => txDone(),
  'tx-type': (a, v) => {
    if (draft.type === v || typeLocked(draft)) return;
    draft.type = v;
    draft.category = null;
    if (v !== 'in') { draft.groupId = null; draft.studentId = null; draft.lesson = false; }
    if (v === 'transfer' && draft.toAccount === draft.account) draft.toAccount = (openAccs().find((x) => x.id !== draft.account) || openAccs()[0]).id;
    refreshSheet(txHtml(), mountTx);
  },
  'tx-cur': (a, v) => {
    const was = draft.currency, exch = draft.toCurrency !== draft.currency;
    if (was === v) return;
    let note = '';
    if (exch) { const t = draft.toAmount; draft.toAmount = draft.amount; draft.amount = t; } // an exchange turned around: what you got is now what you give
    else if (draft.amount > 0) { // 100 000 so'm never silently becomes $100,000 (audit B15)
      const old = draft.amount;
      draft.amount = somRate() ? roundCur(conv(old, was, v), v) : 0;
      note = draft.amount ? `${fmt(old, was)} is ${fmt(draft.amount, v)} at the bank rate` : 'No dollar rate yet: type the amount again';
    }
    draft.currency = v;
    draft.toCurrency = exch ? OTHER[v] : v;
    refreshSheet(txHtml(), mountTx);
    if (note) toast(note);
  },
  'tx-exch': (a, v) => {
    draft.toCurrency = v === 'other' ? OTHER[draft.currency] : draft.currency;
    // "You got" is filled in from the bank rate until you type it yourself (audit B14)
    if (v === 'other' && !(draft.toAmount > 0)) { draft.toAuto = true; fillToAmount(); }
    refreshSheet(txHtml(), mountTx);
  },
  'pick-acc': (a, v) => { draft.account = v; pick(a, '.acc-pick'); },
  'pick-from': (a, v) => { draft.account = v; pick(a, '.acc-pick'); syncTx(); },
  'pick-to': (a, v) => { draft.toAccount = v; pick(a, '.acc-pick'); syncTx(); },
  'pick-cat': (a, v) => { draft.category = v; pick(a, '.cats'); },
  'ev-allcats': () => openSheet(catsPageHtml(), null),
  'ev-cat-pick': (a, v) => { draft.category = v; reopenTx(); },
  'ev-cats-back': () => reopenTx(),
  'ev-more': (a, v, force) => {
    const box = document.getElementById('ev-more'), row = document.querySelector('.ev-more-row'); if (!box || !row) return;
    draft.more = force ? true : !draft.more;
    box.hidden = !draft.more; row.setAttribute('aria-expanded', draft.more ? 'true' : 'false');
    const sum = document.getElementById('ev-more-sum'); if (sum) sum.textContent = moreSum(draft);
    if (draft.more && !force) requestAnimationFrame(() => row.scrollIntoView({ block: 'start', behavior: 'smooth' }));
  },
  'pick-person': (a, v) => { draft.person = v; $('#person').value = v; pick(a, '.quick'); },
  'pick-group': (a, v) => {
    const g = grp(v);
    draft.groupId = g ? g.id : null;
    if (g) {
      if (!draft.amount && g.fee) { draft.amount = g.fee.amount; draft.currency = g.fee.currency; }
      if (!draft.category && S.cats.in.some((c) => c.id === 'lessons')) draft.category = 'lessons';
      if (!draft.forMonth) draft.forMonth = draft.date.slice(0, 7);
      if (!g.students.some((s) => s.id === draft.studentId)) draft.studentId = null;
    } else draft.studentId = null;
    refreshSheet(txHtml(), mountTx);
  },
  'pick-student': (a, v, id) => {
    const s = grp(draft.groupId) && grp(draft.groupId).students.find((x) => x.id === id);
    if (!s) return;
    draft.studentId = s.id; draft.person = s.name;
    $('#person').value = s.name;
    pick(a, '.quick');
  },
  'pick-month': (a, v) => { draft.forMonth = v; refreshSheet(txHtml(), mountTx); },
  'new-cat-inline': () => openCatForm(draft.type, null, reopenTx),
  'save-tx': () => saveTx(),
  'del-tx': async () => {
    const d = draft;
    if (!d || !d.id) return;
    const t0 = S.tx.find((t) => t.id === d.id) || (S.records || []).find((t) => t.id === d.id);
    if (!t0) return;
    // ask once (SYSTEM §5); the original of an "Every month" entry asks what happens to the monthly copies (audit B6)
    const what = `${t0.type === 'transfer' ? `${acc(t0.account).name} → ${acc(t0.toAccount).name}` : t0.person || cat(t0.type, t0.category).name} · ${fmt(t0.amount, t0.currency)}`;
    const copies = t0.repeat ? S.tx.filter((t) => t.fromRepeat === t0.id) : [];
    const ans = await ask({
      title: t0.type === 'transfer' ? 'Delete this transfer?' : 'Delete this entry?',
      msg: !t0.repeat ? what : copies.length ? `${what}. It is added every month. Both choices delete this entry: “Delete this one” keeps adding it each month, “Stop monthly” stops that too.` : `${what}. It is added every month: deleting it stops that too.`,
      ok: t0.repeat && copies.length ? 'Delete this one' : 'Delete', alt: t0.repeat && copies.length ? 'Stop monthly' : null, destructive: true,
    });
    if (!ans || draft !== d) return;
    if (d.record && BR.delRecord()) return;
    const removed = S.tx.find((t) => t.id === d.id);
    if (!removed) return;
    S.tx = S.tx.filter((t) => t !== removed);
    const feeTx = S.tx.find((t) => t.nxFeeOf === removed.id); // 20 Nov: its bank fee goes with it (next.js)
    if (feeTx) S.tx = S.tx.filter((t) => t !== feeTx);
    // The monthly copies go on: the newest copy carries the "Every month" on, and the others point to it.
    let heir = null;
    if (ans === true && copies.length) {
      heir = copies.slice().sort(sortTx)[0];
      Object.assign(heir, { repeat: removed.repeat, repeatDay: removed.repeatDay, repeatNext: removed.repeatNext });
      delete heir.fromRepeat;
      copies.forEach((c) => { if (c !== heir) c.fromRepeat = heir.id; });
    }
    // Deleting a "paid for a goal" expense gives the goal its money back, with the "Left over" line it made;
    // the parts Split money in put into goals from it go too; what it took from goals goes back into them.
    const pulled = pullContribs((c) => c.txId === removed.id || c.auto === removed.id || c.spent === removed.id || c.left === removed.id);
    pulled.forEach(({ g, lines }) => { if (lines.some((c) => c.txId === removed.id)) delete g.paid; });
    save(); txDone(); render();
    const cur = removed.type === 'in' ? removed.currency : null;
    // (always Undo — when goals now hold too much, the Goals page offers “Fix it”)
    const short = cur && goalsShort(cur) ? ` — goals now hold ${fmtG(-freeMoney(cur), cur)} more than you have` : '';
    undoToast((removed.type === 'transfer' ? 'Transfer deleted' : 'Entry deleted') + short, () => {
      if (!S.tx.some((t) => t.id === removed.id)) S.tx.push(removed);
      if (feeTx && !S.tx.some((t) => t.id === feeTx.id)) S.tx.push(feeTx);
      putContribs(pulled);
      if (heir) {
        const h = S.tx.find((t) => t.id === heir.id);
        if (h) { delete h.repeat; delete h.repeatDay; delete h.repeatNext; h.fromRepeat = removed.id; }
        S.tx.forEach((t) => { if (t.fromRepeat === heir.id) t.fromRepeat = removed.id; });
      }
    });
  },

  // accounts
  account: (a, v, id) => openAccount(id),
  'new-account': () => openAccountForm(),
  'edit-account': (a, v, id) => openAccountForm(id),
  'acc-kind': (a, v) => { adraft.kind = v; pick(a, '.kinds'); $('#acc-preview').innerHTML = accIc(adraft, 'xl'); },
  'acc-color': (a, v) => { adraft.color = v; refreshSheet(accountFormHtml(), mountAccountForm); },
  'save-account': () => saveAccount(),
  'del-account': (a, v, id) => deleteAccount(id),
  'reopen-account': (a, v, id) => reopenAccount(id),
  'add-to-acc': (a, v, id) => openTx(null, { account: id, back: () => openAccount(id) }),
  'transfer-from': (a, v, id) => openTx(null, { type: 'transfer', account: id, back: () => openAccount(id) }),
  'acc-history': (a, v, id) => { UI.hView = 'entries'; UI.hAcc = id; UI.hType = 'all'; closeSheet(); goTab('history'); },

  // categories
  'open-cats': (a, v) => { catsBack = null; openCats(v); },
  'edit-cats-inline': () => { catsBack = reopenTx; openCats(draft.type); },
  'cats-back': () => { const b = catsBack; catsBack = null; if (b && draft) b(); else closeSheet(); },
  'del-cat-row': (a, v, id) => deleteCat({ type: catType, id }),
  'cats-type': (a, v) => { catType = v; refreshSheet(catsHtml(), mountCats); },
  'edit-cat': (a, v, id) => openCatForm(catType, id, null),
  'new-cat': () => openCatForm(catType, null, null),
  'cat-cancel': () => catBack(),
  'cat-glyph': (a, v) => { cdraft.g = v; pick(a, '.icon-picker'); $('#cat-preview').innerHTML = ic(cdraft.g, cdraft.c, 'xl'); },
  'cat-color': (a, v) => { cdraft.c = v; refreshSheet(catFormHtml(), mountCatForm); },
  'save-cat': () => saveCat(),
  'del-cat': () => deleteCat(),

  // goals
  'new-goal': () => openGoalForm(),
  goal: (a, v, id) => openGoal(id),
  'edit-goal': (a, v, id) => openGoalForm(id),
  'goal-apart': (a) => {
    const g = goalById(gid);
    if (!g) return;
    if (a.checked) g.apart = true; else delete g.apart;
    save(); render();
    const hint = $('#g-apart-hint');
    if (hint) hint.innerHTML = apartHint(g);
    toast(a.checked ? 'Left out of your total' : 'Counted in your total again');
  },
  'goal-pause': () => { // stop for a while / turn back on; Undo puts everything back
    const g = goalById(gid);
    if (!g || g.paid) return;
    const was = { paused: g.paused, auto: g.auto };
    let cut = false;
    if (g.paused) {
      delete g.paused;
      const room = 100 - (splitTotal() - (g.auto || 0)); // other goals may have taken its share meanwhile
      if ((g.auto || 0) > room) { cut = true; if (room > 0) g.auto = room; else delete g.auto; }
    } else g.paused = todayIso();
    save(); buzz(); render(); refreshGoalSheet();
    undoToast(g.paused ? `${g.name} is paused` : cut ? `${g.name} is on again · now gets ${g.auto || 0}% (the rest is taken by other goals)` : `${g.name} is on again`, () => {
      if (was.paused) g.paused = was.paused; else delete g.paused;
      if (was.auto) g.auto = was.auto; else delete g.auto;
      refreshGoalSheet();
    });
  },
  'pick-icon': (a, v) => { gdraft.icon = v; pick(a, '.emojis'); },
  'goal-cur': (a, v) => {
    if (gdraft.currency === v || goalCurLocked(gdraft)) return;
    // typed amounts are changed at the bank rate, never kept as the same digits (audit B15)
    const was = gdraft.currency, r = somRate(), had = gdraft.target > 0 || gdraft.initial > 0;
    const cv = (x) => (x > 0 && r ? roundCur(conv(x, was, v), v) : 0);
    gdraft.target = cv(gdraft.target);
    gdraft.initial = cv(gdraft.initial);
    gdraft.currency = v;
    refreshSheet(goalFormHtml(), mountGoalForm);
    if (had) toast(r ? `Changed to ${v === 'UZS' ? "so'm" : 'dollars'} at the bank rate` : 'No dollar rate yet: type the amount again');
  },
  'save-goal': () => saveGoal(),
  'del-goal': async (a, v, id) => {
    const g0 = goalById(id);
    if (!g0) return;
    const has = goalSaved(g0);
    if (!(await ask({ title: `Delete “${g0.name}”?`, msg: has > 0 ? `The ${fmtG(has, g0.currency)} in it becomes free money again.` : 'There is no money in it.', ok: 'Delete goal', destructive: true }))) return;
    const idx = S.goals.indexOf(g0);
    if (idx < 0) return;
    const removed = S.goals[idx];
    S.goals.splice(idx, 1);
    // Money moved from this goal into others stays there; its own money becomes free again.
    save(); closeSheet(); render();
    undoToast(goalSaved(removed) > 0 ? `Goal deleted — ${fmtG(goalSaved(removed), removed.currency)} is free money again` : 'Goal deleted', () => { if (!S.goals.some((g) => g.id === removed.id)) S.goals.splice(Math.min(idx, S.goals.length), 0, removed); });
  },
  'goal-move': (a, v) => openMove(Number(v)),
  'mv-set': (a, v) => { mv.amount = Number(v); const inp = $('#mv-amt'), c = goalById(mv.gid).currency; if (inp) inp.value = shownAmount(conv(mv.amount, c, dispCur(c)), dispCur(c)); syncMove(sheet.sh); },
  'mv-src': (a, v) => { mv.sources = mv.sources.includes(v) ? mv.sources.filter((x) => x !== v) : [...mv.sources, v]; syncMove(sheet.sh); },
  'mv-dest': (a, v) => { mv.dest = v; pick(a, '.grp-pick'); syncMove(sheet.sh); },
  'mv-save': () => saveMove(),
  'goal-spend': () => {
    const g = goalById(gid);
    if (!g) return;
    if (g.open) { openTx(null, { type: 'out', currency: g.currency, from: [g.id], back: () => openGoal(g.id) }); return; }
    // Paying everything that's in the envelope finishes the goal when it covers the rest of it.
    openTx(null, { type: 'out', amount: goalSaved(g), currency: g.currency, note: g.name, goalSpend: g.id, goalLast: goalStats(g).left <= 0.004, back: () => openGoal(g.id) });
  },
  'goals-fix': (a, v) => openFix(v),
  'fx-pick': (a, v) => { fx.picks = fx.picks.includes(v) ? fx.picks.filter((x) => x !== v) : [...fx.picks, v]; buzz(); syncFix(sheet.sh); },
  'fix-save': () => saveFix(),
  'goal-kind': (a, v) => { gdraft.open = v === 'open'; refreshSheet(goalFormHtml(), mountGoalForm); },
  'g-auto': (a, v) => {
    const next = clamp((gdraft.auto || 0) + Number(v), 0, goalAutoMax());
    if (next === (gdraft.auto || 0)) return;
    gdraft.auto = next;
    buzz();
    syncGoalAuto(sheet.sh);
  },
  take: (a, v) => {
    // tap = take it from here; when the picked places don't cover the amount, the tap adds a place
    const p = takePlan(draft), from = p ? p.from : draft.from;
    if (from.includes(v)) { if (from.length > 1) draft.from = from.filter((x) => x !== v); }
    else draft.from = !p || p.short <= 0 ? [v] : [...from, v];
    buzz();
    syncTx();
  },
  split: () => openSplit(),
  'split-step': (a, v, id) => splitStep(id, Number(v)),
  'g-all-free': () => {
    gdraft.initial = Math.max(0, freeMoney(gdraft.currency));
    const inp = $('#g-init');
    if (inp) { inp.value = shownAmount(gdraft.initial, gdraft.currency); inp.dispatchEvent(new Event('input')); }
  },
  'del-contrib': async (a, v, id) => {
    const g = S.goals.find((x) => x.id === gid);
    const c = g && g.contribs.find((x) => x.id === id);
    if (!c) return;
    // A line made by an entry belongs to that entry: removing only the line would count the money twice (audit B8).
    const link = c.txId || c.spent || c.auto;
    if (link) {
      const t = S.tx.find((x) => x.id === link);
      if (!t) return toast('This line comes from an entry that is no longer in History');
      if (await ask({ title: 'This line comes from an entry', msg: 'To change or remove it, change or delete the entry in History.', ok: 'Open the entry' })) openTx(t.id, { back: () => openGoal(g.id) });
      return;
    }
    if (!(await ask({ title: c.pair ? 'Undo this move?' : 'Remove this line?', msg: `${c.note || (c.amount >= 0 ? 'Added' : 'Taken out')} · ${fmtG(c.amount, g.currency, { sign: true })}${c.pair ? '. Both goals change back.' : ''}`, ok: c.pair ? 'Undo move' : 'Remove', destructive: true }))) return;
    // A move between goals has two halves — undoing one undoes both.
    const pulled = pullContribs((k) => k === c || (c.pair && k.pair === c.pair));
    if (goalSaved(g) > 0) delete g.paid;
    save(); render(); refreshGoalSheet();
    undoToast(c.pair ? 'Move undone in both goals' : 'Line removed', () => { putContribs(pulled); refreshGoalSheet(); });
  },

  // report
  report: (a, v) => openReport(v),
  'rep-month': (a, v) => { rep.ym = ymShift(rep.ym, Number(v)); refreshSheet(reportHtml(), null); },
  'rep-cur': (a, v) => { rep.cur = v; refreshSheet(reportHtml(), null); },
  'rep-share': (a) => { a.disabled = true; shareReport().finally(() => { a.disabled = false; }); },

  // settings
  'set-cur': (a, v) => { S.settings.currency = v; UI.cur = v; save(); render(); refreshSheet(settingsHtml(), mountSettings); },
  'set-look': (a, v) => { try { localStorage.setItem('budget-look', v === 'glass' ? 'glass' : 'normal'); } catch (e) { /* not needed */ } applyLook(); refreshSheet(settingsHtml(), mountSettings); },
  'set-theme': (a, v) => { S.settings.theme = v; save(); applyTheme(); refreshSheet(settingsHtml(), mountSettings); drawCharts(false); },
  'change-pin': () => setPinFlow((ok) => { if (ok) toast('Passcode changed'); }),
  export: () => exportBackup(),
  'share-backup': () => shareBackup(),
  import: () => $('#import-file').click(),
  'load-demo': async () => {
    if (S.tx.length && !(await ask({ title: 'Add demo data?', msg: 'Sample entries will be mixed in with yours. You can remove them later in Settings — your own entries stay.', ok: 'Add demo data' }))) return;
    const d = makeDemo();
    S.tx.push(...d.tx);
    S.goals.push(...d.goals);
    UI.cur = S.settings.currency;
    save(); render(true);
    if (sheet) refreshSheet(settingsHtml(), mountSettings);
    toast('Demo data loaded');
  },
  'clear-demo': async () => {
    if (!(await ask({ title: 'Remove demo data?', msg: 'Only the sample entries and goals are removed. Anything you added yourself stays.', ok: 'Remove demo data', destructive: true }))) return;
    S.tx = S.tx.filter((t) => !t.demo);
    S.goals = S.goals.filter((g) => !g.demo);
    save(); render();
    if (sheet) refreshSheet(settingsHtml(), mountSettings);
    toast('Demo data removed');
  },
  copies: () => openCopies(),
  'copy-open': (a, v, id) => restoreCopy(id),
  'quick-backup': () => { if (canShareFiles) shareBackup(); else openSettings(); },
  erase: async () => {
    if (!(await ask({ title: 'Erase all data?', msg: 'Every entry, account, group, goal, your schedule and settings will be deleted from the app. For two weeks you can still bring them back from Settings → Automatic copies.', ok: 'Erase everything', destructive: true }))) return;
    await keepCopy('before', 'Before erasing');
    S = blank(); BR.replaced(); save(); applyTheme(); UI.cur = 'UZS'; UI.hAcc = 'all'; UI.hGroup = 'all';
    closeSheet(); render(); toast('All data erased');
  },
});
$('#import-file').addEventListener('change', (e) => {
  const f = e.target.files && e.target.files[0];
  e.target.value = '';
  if (f) importBackupFile(f);
});
