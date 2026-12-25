'use strict';
/* Weekly schedule, the shared part: names of activities, holidays, the week row, swiping between days, the name and type of an
   activity, schedule links. The page itself, the block form, colors and moving are in schedule2.js (25 Dec 2026). */

// ================= Data =================
function actView(id) {
  const a = S.schedule.acts.find((x) => x.id === id) || S.schedule.acts.find((x) => x.id === 'free');
  const g = grp(a.groupId);
  return { ...a, name: g ? g.name : a.name, color: g ? g.color : a.color, group: g };
}
function dayPlan(di) {
  const d = S.schedule.days[di];
  let t = d.start;
  return d.blocks.map((b) => { const r = { ...b, from: t, to: t + b.dur, a: actView(b.act), brk: breakFor(b.act, iso(weekDate(di))) }; t += b.dur; return r; });
}
// Breaks (holidays, trips) set in Teacher: localStorage "teacher-breaks" = [{ from, to, label, gids }]. A lesson block on such a day
// stays in the plan but is greyed out and not counted as a lesson (this week only: the week view shows this week's dates).
function teacherBreaks() { try { const l = JSON.parse(localStorage.getItem('teacher-breaks') || '[]'); return Array.isArray(l) ? l : []; } catch (e) { return []; } }
function breakFor(actId, k) { // k = the date (25 Dec: any week, not only this one)
  if (!/^T./.test(actId || '')) return '';
  const gid = actId.slice(1), p = teacherBreaks().find((x) => k >= x.from && k <= x.to && (!x.gids || !x.gids.length || x.gids.includes(gid)));
  return p ? p.label || 'Break' : '';
}
const isT = (id) => typeof BR !== 'undefined' && BR.isT && BR.isT(id);
const hasSchedule = () => S.schedule.items.length > 0;
const clock = (min) => `${Math.floor(min / 60) % 24}:${pad2(min % 60)}`; // 9:00 rather than 09:00
const weekDate = (i) => addDays(new Date(), i - todayIdx()); // this week's date of weekday i (0 = Monday)
const lessonsIn = (plan) => plan.filter((b) => b.a.kind === 'lesson' && !b.brk);
const minutesIn = (list) => list.reduce((a, b) => a + b.dur, 0);
const freeIn = (plan) => minutesIn(plan.filter((b) => b.a.kind === 'free'));
// ================= Page =================
function scheduleEmpty() {
  return `<section class="card empty">
    <div class="big">${ic('calendar', '#007AFF', 'xl')}</div>
    <h3>Plan your week</h3>
    <p>Add lessons, travel, university and free time — each with its own colour. If Claude sent you a schedule link, open it once on this phone and it fills in by itself.</p>
    <button class="btn" data-act="sched-add">Add the first block</button>
  </section>`;
}

// ================= Day: one day as a list =================
// This week's dates in one slim row; the dots are that day's lessons. The blue circle is a piece of
// its own (.ws-ind), so it can glide from day to day, follow a finger sliding along the row, and
// move along with a swipe of the day below.
let wsLast = null, wsFrom = null; // the day it showed last time; where the next glide starts (may be between two days)
function weekStrip(di) {
  const today = todayIdx();
  const from = wsFrom != null ? wsFrom : wsLast != null ? wsLast : di;
  wsFrom = null;
  wsLast = di;
  return `<div class="wstrip${from !== di ? ' glide' : ''}" id="wstrip"><i class="ws-ind" style="--i:${di};--from:${from}"></i>${WK.map((n, i) => `<button class="${i === di ? 'sel' : ''} ${i === today ? 'today' : ''}" data-act="sched-day" data-v="${i}" aria-label="${WEEK[i]}"><small>${n}</small><b class="num">${weekDate(i).getDate()}</b><span class="wdots">${lessonsIn(dayPlan(i)).slice(0, 4).map((b) => `<i style="--c:${b.a.color}"></i>`).join('')}</span></button>`).join('')}</div>`;
}
// Puts the circle at `pos` — a day, or somewhere between two while it moves. The number it covers
// turns white; `lift` makes it look picked up (under the finger).
function wsPaint(strip, pos, lift) {
  const ind = $('.ws-ind', strip);
  if (!ind) return;
  ind.style.animation = 'none';
  ind.style.transform = `translateX(${(pos * ind.offsetWidth).toFixed(1)}px)${lift ? ' scale(1.12)' : ''}`;
  const n = Math.round(pos), lit = Math.abs(pos - n) < 0.3 ? n : -1;
  strip.classList.add('moving');
  $$(':scope > button', strip).forEach((b, i) => b.classList.toggle('lit', i === lit));
}
// Back to the chosen day (it glides there).
function wsRest(strip) {
  const ind = $('.ws-ind', strip);
  if (ind) { ind.style.transform = ''; ind.style.transition = ''; }
  strip.classList.remove('moving');
  $$(':scope > button', strip).forEach((b) => b.classList.remove('lit'));
}
function afterSchedule() {
  if (UI.sView === 'day') { fillDay(); bindDayPager($('#dday')); }
  UI.sDir = 0;
}
// The whole space under the week row takes a swipe, even below a short day.
function fillDay() {
  const dd = $('#dday');
  if (!dd) return;
  dd.style.minHeight = '';
  const pb = parseFloat(getComputedStyle($('#view')).paddingBottom) || 0;
  dd.style.minHeight = Math.max(0, Math.floor(window.innerHeight - pb - (dd.getBoundingClientRect().top - $('#view').getBoundingClientRect().top))) + 'px';
}
// Swipe the day sideways (see bindPager): the next or previous day comes in from the side and the
// circle in the week row glides along. Monday and Sunday are the ends of the week.
function bindDayPager(el) {
  const strip = $('#wstrip');
  bindPager(el, {
    has: (dir) => UI.sDay + dir >= 0 && UI.sDay + dir <= 6,
    page: (dir) => dayBody(UI.sDay + dir),
    move: (p, ease) => {
      if (!strip) return;
      if (ease) $('.ws-ind', strip).style.transition = ease;
      wsPaint(strip, clamp(UI.sDay + p, 0, 6));
    },
    go: (dir) => { UI.sDay += dir; wsFrom = UI.sDay; render(); },
    rest: () => { if (strip) wsRest(strip); },
  });
}
// from: where the circle starts gliding (the finger's place after sliding along the row)
function showDay(i, dir, from) {
  if (i === UI.sDay) return;
  const y = window.scrollY;
  UI.sDir = dir || (i > UI.sDay ? 1 : -1);
  if (from != null) wsFrom = from;
  UI.sDay = i;
  buzz();
  render();
  settleScroll(y);
}
// Press on the week row and slide along it: the circle follows the finger and the day under it
// opens when you let go — like the tab bar. A tap still opens a day at once.
function bindWeekSlide() {
  let st = null, slidAt = 0;
  document.addEventListener('pointerdown', (e) => {
    const strip = e.button > 0 ? null : e.target.closest('.wstrip');
    st = strip ? { strip, id: e.pointerId, x0: e.clientX, y0: e.clientY, on: false, over: -1, pos: 0 } : null;
  });
  document.addEventListener('pointermove', (e) => {
    if (!st || e.pointerId !== st.id) return;
    if (!st.on) {
      const dx = Math.abs(e.clientX - st.x0), dy = Math.abs(e.clientY - st.y0);
      if (dy > 10 && dy > dx) { st = null; return; }
      if (dx < 8) return;
      st.on = true;
      try { st.strip.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    }
    const r = st.strip.getBoundingClientRect(), w = (r.width - 8) / 7;
    st.pos = clamp((e.clientX - r.left - 4) / w - 0.5, 0, 6);
    wsPaint(st.strip, st.pos, true);
    const over = Math.round(st.pos);
    if (over !== st.over) { if (st.over >= 0) tick(); st.over = over; }
  });
  const end = (e) => {
    if (!st || e.pointerId !== st.id) return;
    const s = st;
    st = null;
    if (!s.on) return;
    slidAt = Date.now();
    if (e.type === 'pointerup' && s.over !== UI.sDay && s.strip.isConnected) showDay(s.over, 0, s.pos);
    else wsRest(s.strip);
  };
  document.addEventListener('pointerup', end);
  document.addEventListener('pointercancel', end);
  document.addEventListener('click', (e) => { if (e.isTrusted && Date.now() - slidAt < 350 && e.target.closest('.wstrip')) { e.stopPropagation(); e.preventDefault(); } }, true);
}
PAGES.schedule = { title: 'Schedule', render: () => '', after: afterSchedule, resize: fillDay };

const parseTime = (v) => { const [h, m] = String(v).split(':').map(Number); return (h || 0) * 60 + (m || 0); };

// ================= Activities (things that fill a block) =================
let actDraft = null;
function openActForm(id, back) {
  const a = id ? S.schedule.acts.find((x) => x.id === id) : null;
  if (a) { const v = actView(a.id); actDraft = { id: a.id, name: v.name, color: v.color, kind: a.kind, was: a.kind, groupId: a.groupId, back }; }
  else actDraft = { id: null, name: '', color: PALETTE[3], kind: 'other', groupId: null, back };
  openSheet(actFormHtml(), mountActForm);
}
function actFormHtml() {
  const d = actDraft, editing = !!d.id;
  const uses = editing ? S.schedule.items.filter((b) => b.a === d.id).length : 0;
  return sheetHead(editing ? `Edit “${esc(d.name)}”` : 'New activity', '<button data-act="act-cancel">Cancel</button>', '<button data-act="act-save">Save</button>') + `
  <div class="sheet-body">
    <div class="blk-preview ${d.kind}" id="act-preview" style="${schVar(editing ? schC(d.id) : '#6CB8FF')}"><div class="bp-title">${esc(d.name || 'Name')}</div><div class="bp-sub">${d.kind === 'lesson' ? 'Lesson' : 'Other activity'}</div></div>
    <div class="form-label">Name</div>
    <div class="group"><label class="field"><input id="act-name" style="text-align:left" placeholder="e.g. University, Gym, Travel, Home" value="${esc(d.name)}" autocomplete="off" enterkeyhint="done" maxlength="30"></label></div>
    <div class="form-label">Kind</div><div class="seg full">${segButtons('act-kind', [['lesson', 'Work group'], ['other', 'Something else']], d.kind)}</div>
    <p class="hint">${d.kind === 'lesson' ? 'Work: shared with the Teacher app. Its days and times are the same in both, and it appears there at once (add the students there).' : 'Personal: it stays in Budget only. Teacher never shows it.'}${editing && d.kind !== d.was ? (d.kind === 'lesson' ? ' Saving makes it a work group: its blocks become lesson days in Teacher.' : ' Saving makes it personal: Teacher stops showing its days and times.') : ''}</p>
    <div class="actions">
      <button class="btn" data-act="act-save">${editing ? 'Save changes' : 'Create'}</button>
      ${editing ? `<button class="btn danger" data-act="act-del">Delete “${esc(d.name)}”</button>${uses ? `<p class="hint">It also takes away its ${plural(uses, 'block')} in the schedule.</p>` : ''}` : ''}
    </div>
  </div>`;
}
function mountActForm(sh) {
  const name = $('#act-name', sh);
  const sync = () => {
    sh.querySelectorAll('[data-act="act-save"]').forEach((b) => { b.disabled = !actDraft.name.trim(); });
    $('.bp-title', $('#act-preview', sh)).textContent = actDraft.name.trim() || 'Name';
  };
  name.addEventListener('input', () => { actDraft.name = name.value; sync(); });
  blurOnEnter(sh);
  sync();
}
async function saveAct() {
  const d = actDraft;
  if (!d.name.trim()) return;
  let a = d.id ? S.schedule.acts.find((x) => x.id === d.id) : null;
  let moved = false;
  if (a && (a.kind === 'lesson') !== (d.kind === 'lesson')) { // work <-> personal: the activity changes sides (its id says which side it is on)
    const toWork = d.kind === 'lesson';
    if (!toWork && !(await ask({ title: `Make “${a.name}” personal?`, msg: 'Teacher stops showing its days and times. Its students and payments are not touched (a group with no students is removed there). Its blocks stay in your schedule.', ok: 'Make personal' }))) return;
    const oldId = a.id, newId = (toWork ? 'Tb' : 'a') + uid();
    S.schedule.items.forEach((b) => { if (b.a === oldId) b.a = newId; });
    if (S.schedule.last === oldId) S.schedule.last = newId;
    a.id = newId; if (!toWork) a.groupId = null;
    d.id = newId; moved = true;
  }
  const groupId = d.kind === 'lesson' && grp(d.groupId) ? d.groupId : null;
  if (a) Object.assign(a, { name: d.name.trim(), color: d.color, kind: d.kind, groupId });
  else { a = { id: (d.kind === 'lesson' ? 'Tb' : 'a') + uid(), name: d.name.trim(), color: d.color, kind: d.kind, groupId }; S.schedule.acts.push(a); }
  const g = grp(groupId);
  if (g) { g.name = a.name; g.color = a.color; }
  save(); buzz(); render();
  if (d.back) d.back(a.id); else closeSheet();
  toast(moved ? (d.kind === 'lesson' ? `${a.name} is a work group now: Teacher shows it` : `${a.name} is personal now: Teacher does not show it`) : d.id ? 'Updated everywhere in your week' : `${a.name} created`);
}
async function deleteAct() {
  const d = actDraft;
  const ok = await ask({ title: `Delete “${d.name}”?`, msg: isT(d.id) ? 'Its lessons become free time and the group has no lesson days in Teacher. Students and payments are not touched (a group with no students is removed there).' : 'Its blocks become free time. Your groups and payments are not touched.', ok: 'Delete', destructive: true });
  if (!ok) return;
  const idx = S.schedule.acts.findIndex((x) => x.id === d.id), act = S.schedule.acts[idx], gone = S.schedule.items.filter((b) => b.a === d.id);
  S.schedule.items = S.schedule.items.filter((b) => b.a !== d.id);
  S.schedule.acts = S.schedule.acts.filter((x) => x.id !== d.id);
  save(); closeSheet(); render();
  undoToast(`${d.name} deleted`, () => { if (act && !S.schedule.acts.some((x) => x.id === act.id)) S.schedule.acts.splice(Math.min(idx, S.schedule.acts.length), 0, act); S.schedule.items.push(...gone.filter((b) => !S.schedule.items.some((x) => x.id === b.id))); });
}
// ================= Schedule links =================
// A schedule can arrive as a link: …/#schedule=<code>. The code is compact base64 JSON:
// { a: [[id, name, colour, kind], …], d: [[startMinute, [[activityId, minutes], …]] × 7] }
function scheduleFromCode(code) {
  const b64 = code.replace(/-/g, '+').replace(/_/g, '/');
  const json = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))));
  if (!json || !Array.isArray(json.a) || !Array.isArray(json.d) || json.d.length !== 7) throw new Error('bad schedule');
  return normSchedule({
    acts: json.a.map(([id, name, color, kind]) => ({ id, name, color, kind })),
    days: json.d.map(([start, blocks]) => ({ start, blocks: (blocks || []).map(([act, dur]) => ({ id: uid(), act, dur })) })),
  });
}
async function importScheduleCode(code) {
  let sch;
  try { sch = scheduleFromCode(code); } catch (e) { toast('That schedule link is damaged'); return; }
  if (hasSchedule() && !(await ask({ title: 'Replace your schedule?', msg: `This link has a full week. Your current schedule will be replaced.${BR.on() ? ' Lesson days from the Teacher app stay as they are.' : ''}`, ok: 'Replace' }))) return;
  // Keep links to groups that already exist with the same lesson names.
  sch.acts.forEach((a) => { const g = S.groups.find((x) => x.name.toLowerCase() === a.name.toLowerCase()); if (g && a.kind === 'lesson') a.groupId = g.id; });
  S.schedule = sch;
  BR.replaced(); // Teacher's lesson days are taken in again, never marked gone
  save();
  UI.sDay = todayIdx();
  if (sheet) closeSheet();
  if (UI.tab === 'schedule') render(true); else goTab('schedule');
  toast('Your schedule is in ✓');
}

// ================= Actions =================
Object.assign(ACTIONS, {
  'sched-view': (a, v) => { const d = segDir(a); UI.sView = v; S.settings.schedView = v; save(); renderSub(a, d); },
  'sched-day': (a, v) => showDay(Number(v)),
  // A day's name in the Week view opens that day (the title and the Day | Week switch stay put).
  'sched-open-day': (a, v) => { UI.sDay = Number(v); UI.sView = 'day'; S.settings.schedView = 'day'; save(); window.scrollTo(0, 0); render(true, -1, 1); },
  'sched-add': () => ACTIONS.fab(),
  'act-cancel': () => { if (actDraft.back) actDraft.back(); else closeSheet(); },
  'act-kind': (a, v) => { actDraft.kind = v; refreshSheet(actFormHtml(), mountActForm); },
  'act-group': (a, v) => {
    actDraft.groupId = v || null;
    const g = grp(v);
    if (g) { actDraft.name = g.name; actDraft.color = g.color; }
    refreshSheet(actFormHtml(), mountActForm);
  },
  'act-save': () => saveAct(),
  'act-del': () => deleteAct(),
});
