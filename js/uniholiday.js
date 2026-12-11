'use strict';
/* University holiday (8 Dec 2026, user: "a holiday for the university, so that it doesn't count, but it stays there").
   You set the dates (e.g. today until 10 Jan) and which activity is your university. On those dates its blocks STAY in the
   schedule, greyed out with "Holiday", and they are not counted: no NOW / NEXT card for them. Lessons, work and travel stay
   as they are. Kept in S.settings.uniOff = [{ id, from, to, acts: [activity id] }] (settings keep any field, so it survives
   loading and syncing). Same look as the Teacher breaks, which grey out lesson blocks. Loaded last (after fix30.js). */
{
  const list = () => (Array.isArray(S.settings.uniOff) ? S.settings.uniOff : []);
  const personal = () => S.schedule.acts.filter((a) => a.kind === 'other');
  const guess = () => personal().filter((a) => /univ|wiut|uni\b|универ|study|class/i.test(a.name)).map((a) => a.id);
  const dLab = (k) => { const d = new Date(k + 'T12:00'); return `${d.getDate()} ${MON[d.getMonth()]}`; };
  const todayK = () => iso(new Date());
  const hit = (actId, k) => list().find((h) => k >= h.from && k <= h.to && (h.acts || []).includes(actId));
  const actName = (h) => (h.acts || []).map((id) => (S.schedule.acts.find((a) => a.id === id) || {}).name).filter(Boolean).join(', ') || 'University';

  // a university block on a holiday date: greyed (b.brk), not counted
  const _bf = breakFor;
  breakFor = function (actId, di) { // eslint-disable-line no-global-assign
    const t = _bf(actId, di); if (t) return t;
    return hit(actId, iso(weekDate(di))) ? 'Holiday' : '';
  };
  const _bs = blockSub;
  blockSub = function (b) { // eslint-disable-line no-global-assign
    if (b.brk && b.a.kind !== 'lesson') return `${esc(b.brk)} · not counted`;
    return _bs(b);
  };

  // the line under the title: set a holiday, or see the one that is on / coming
  function holRow() {
    if (!hasSchedule() || !personal().length) return '';
    const k = todayK(), now = list().filter((h) => h.to >= k).sort((a, b) => (a.from < b.from ? -1 : 1));
    if (!now.length) return `<button class="hol-row" data-act="hol-open">${ic('gradcap', '#AF52DE')}<span><b>University holiday</b><small>No classes for a while? Set the dates</small></span>${I.chev}</button>`;
    return now.map((h) => { const on = h.from <= k;
      return `<button class="hol-row on" data-act="hol-open" data-id="${h.id}">${ic('gradcap', '#AF52DE')}<span><b>${on ? 'Holiday now' : 'Holiday from ' + dLab(h.from)} · ${esc(actName(h))}</b><small>${on ? 'Until' : 'Till'} ${dLab(h.to)} · greyed, not counted</small></span>${I.chev}</button>`; }).join('');
  }
  const P = PAGES.schedule, _r = P.render;
  P.render = function () {
    const h = _r.apply(this, arguments);
    try { const row = holRow(); return row ? h.replace('</header>', `</header><div class="hol-wrap">${row}</div>`) : h; } catch (e) { return h; }
  };

  // the pop-up
  let hd = null;
  function holHtml() {
    const editing = !!hd.id, acts = personal();
    return sheetHead(editing ? 'University holiday' : 'New holiday', '<button data-act="hol-cancel">Cancel</button>', '<button data-act="hol-save">Save</button>') + `
    <div class="sheet-body">
      <div class="form-label">From</div>
      <div class="group"><label class="row field"><span>First day</span><input type="date" id="hol-from" value="${hd.from}"></label></div>
      <div class="form-label">Until</div>
      <div class="group"><label class="row field"><span>Last day off</span><input type="date" id="hol-to" value="${hd.to}" min="${hd.from}"></label></div>
      <div class="form-label">Which activity</div>
      <div class="hol-acts">${acts.map((a) => `<button class="${hd.acts.includes(a.id) ? 'on' : ''}" style="--c:${actView(a.id).color}" data-act="hol-act" data-v="${a.id}"><i></i>${esc(actView(a.id).name)}</button>`).join('')}</div>
      <p class="hint">Its blocks stay in your week on those days, greyed out with “Holiday”, and are not counted. Lessons, work and separate travel blocks stay as they are; a commute joined to it is crossed out with it.</p>
      <div class="actions">
        <button class="btn" data-act="hol-save">${editing ? 'Save changes' : 'Set holiday'}</button>
        ${editing ? '<button class="btn danger" data-act="hol-del">End this holiday</button>' : ''}
      </div>
    </div>`;
  }
  function mountHol(sh) {
    const f = $('#hol-from', sh), t = $('#hol-to', sh);
    const on = () => { hd.from = f.value || hd.from; if (t.value && t.value < hd.from) t.value = hd.from; t.min = hd.from; hd.to = t.value || hd.to; };
    f.addEventListener('change', on); t.addEventListener('change', on); f.addEventListener('input', on); t.addEventListener('input', on);
  }
  function openHol(id) {
    const h = id ? list().find((x) => x.id === id) : null, k = todayK();
    hd = h ? { id: h.id, from: h.from, to: h.to, acts: [...(h.acts || [])] } : { id: null, from: k, to: iso(addDays(new Date(), 14)), acts: guess() };
    if (!hd.acts.length && personal().length === 1) hd.acts = [personal()[0].id];
    openSheet(holHtml(), mountHol);
  }
  Object.assign(ACTIONS, {
    'hol-open': (a, v, id) => openHol(id || null),
    'hol-cancel': () => closeSheet(),
    'hol-act': (a, v) => { const sh = sheet && sheet.sh; if (sh) { const f = $('#hol-from', sh), t = $('#hol-to', sh); if (f && f.value) hd.from = f.value; if (t && t.value) hd.to = t.value; }
      hd.acts = hd.acts.includes(v) ? hd.acts.filter((x) => x !== v) : [...hd.acts, v]; refreshSheet(holHtml(), mountHol); },
    'hol-save': () => {
      const sh = sheet && sheet.sh; if (sh) { const f = $('#hol-from', sh), t = $('#hol-to', sh); if (f && f.value) hd.from = f.value; if (t && t.value) hd.to = t.value; }
      if (!hd.acts.length) return toast('Choose the activity (your university)');
      if (!hd.from || !hd.to || hd.to < hd.from) return toast('Check the dates');
      const all = list().filter((x) => x.id !== hd.id);
      all.push({ id: hd.id || uid(), from: hd.from, to: hd.to, acts: hd.acts });
      S.settings.uniOff = all.filter((x) => x.to >= iso(addDays(new Date(), -60))); // old holidays clean themselves up after two months
      save(); buzz(); closeSheet(); render();
      toast(`Holiday set: ${dLab(hd.from)} – ${dLab(hd.to)}`);
    },
    'hol-del': async () => {
      const was = list().find((x) => x.id === hd.id); if (!was) return closeSheet();
      if (!(await ask({ title: 'End this holiday?', msg: `${actName(was)} counts again on all days.`, ok: 'End holiday' }))) return;
      S.settings.uniOff = list().filter((x) => x.id !== was.id); save(); closeSheet(); render();
      undoToast('Holiday ended', () => { S.settings.uniOff = [...list(), was]; save(); render(); });
    },
  });
}
