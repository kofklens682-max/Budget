'use strict';
/* Island link (26 Dec 2026). The Island app on the same phone keeps what he added from the black pill; Budget fetches it here and counts it.
   Nothing goes online: the address is 127.0.0.1 (this phone), and Island answers only with the secret key it gave through "Link to Budget"
   (…/Budget/#island=KEY; the part after # is never sent to a website). Each entry has its own id, so it can never be counted twice. */
(function () {
  const AT = 'http://127.0.0.1:47615', KEY_AT = 'budget-island-key', GOT_AT = 'budget-island-got';
  const get = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const put = (k, v) => { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } };
  const got = () => { try { const a = JSON.parse(get(GOT_AT) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } };

  async function ask(path, key, body) {
    const c = new AbortController(), t = setTimeout(() => c.abort(), body && body.first ? 60000 : 8000); // (the first time Chrome asks him for permission)
    try {
      const o = { headers: { 'x-island-key': key }, signal: c.signal, cache: 'no-store' };
      if (body) { o.method = 'POST'; o.headers['content-type'] = 'application/json'; o.body = JSON.stringify(body); }
      let r;
      try { r = await fetch(AT + path, { ...o, targetAddressSpace: 'loopback' }); } // Chrome's word for "this phone itself"
      catch (x) { if (!/targetAddressSpace/.test(String(x && x.message))) throw x; r = await fetch(AT + path, o); } // an older Chrome does not know the word
      if (!r.ok) throw new Error('island ' + r.status);
      return await r.json();
    } finally { clearTimeout(t); }
  }
  // his own accounts and categories, the most used first
  const setup = () => ({ accounts: S.accounts.map((a) => ({ id: a.id, name: a.name })), out: catsByUse('out').map((c) => ({ id: c.id, name: c.name, c: c.c })), in: catsByUse('in').map((c) => ({ id: c.id, name: c.name, c: c.c })) });

  function count(e) {
    const at = new Date(e.at), type = e.type === 'in' ? 'in' : 'out';
    const day = Number.isFinite(at.getTime()) ? iso(at) : todayIso();
    const rec = { id: e.id, type, amount: Math.round(e.sum), currency: 'UZS', account: S.accounts.some((a) => a.id === e.acc) ? e.acc : S.accounts[0].id, date: day > todayIso() ? todayIso() : day, note: '', createdAt: e.at || Date.now(), person: '', category: S.cats[type].some((c) => c.id === e.cat) ? e.cat : OTHER_CAT[type], island: true };
    const plan = splitPlan(rec), take = type === 'out' ? takePlan(rec) : null; // money in goes into goals by his %, the same as when he types it in Budget
    S.tx.push(rec); applySplit(rec, plan); applyTake(rec, take);
    return rec;
  }
  const ok = (e) => e && /^isl[a-z0-9]{6,24}$/.test(e.id) && Number.isFinite(e.sum) && e.sum >= 1 && e.sum <= 999999999999;

  // Chrome's own permission "connect to apps on this device": granted, prompt (not asked yet), denied, or '' (a Chrome without this rule)
  async function allowed() {
    for (const name of ['loopback-network', 'local-network-access']) try { return (await navigator.permissions.query({ name })).state; } catch (e) { /* not known here */ }
    return '';
  }
  let busy = false;
  async function fetchNew(key) {
    if (busy || !key) return; busy = true;
    try {
      if (/prompt|denied/.test(await allowed())) return; // never a surprise question when Budget opens: only the Link button asks
      const l = ((await ask('/list', key)).entries || []).filter(ok);
      const had = new Set(got()), fresh = l.filter((e) => !had.has(e.id) && !S.tx.some((t) => t.id === e.id));
      if (fresh.length) {
        const recs = fresh.map(count); save();
        if (quickFailed) return; // not written down on this phone: Island keeps them and Budget asks again next time
        put(GOT_AT, JSON.stringify([...got(), ...recs.map((r) => r.id)].slice(-400)));
        if (typeof sheet === 'undefined' || !sheet) render();
        whenOpen(() => toast(recs.length === 1 ? `From Island: ${recs[0].type === 'in' ? '+' : '−'}${fmt(recs[0].amount, 'UZS')} ${cat(recs[0].type, recs[0].category).name}` : `From Island: ${recs.length} entries counted`));
      }
      if (l.length) await ask('/done', key, { ids: l.map((e) => e.id) });
      const now = JSON.stringify(setup()); if (now !== sent) { await ask('/setup', key, JSON.parse(now)); sent = now; }
    } catch (e) { /* Island is off: its entries wait there */ } finally { busy = false; }
  }
  let sent = '';

  /* 27 Dec: linking has its own sheet. Chrome asks its question after a tap, and if the link fails the sheet says exactly why. */
  let linkKey = '', linking = false;
  const SAY = {
    start: ['Link Island to Budget', 'Tap the button. If Chrome asks to connect to apps or devices, tap Allow (Разрешить).', 'Link now'],
    wait: ['Linking…', 'If Chrome asks to connect to apps or devices, tap Allow (Разрешить).', ''],
    prompt: ['Not allowed yet', 'Tap the button again. When Chrome asks, tap Allow (Разрешить).', 'Try again'],
    denied: ['Chrome blocks it', '1. Tap the small icon on the left of the address, at the top of Chrome.<br>2. Open Permissions (Разрешения).<br>3. Allow the one about apps on this device or the local network.<br>4. Come back here and tap the button.<br><br><b>Never tap “Delete data” (Удалить данные) there: it would erase your Budget.</b> If you do not see the permission, stop and send a screenshot to Claude.', 'Try again'],
    old: ['This link is old', 'Open Island and tap Link to Budget again.', ''],
    off: ['Island did not answer', 'Chrome allows it, but Island is not running. Open Island, check that it is on, and tap Link to Budget again.', 'Try again'],
  };
  function show(k) { // always the same <h3>: the sheet then changes its text in place, and Back closes it
    const [t, p, b] = SAY[k];
    openSheet(`<div class="sheet-head"><span></span><h3>Link Island</h3><button data-act="close-sheet">Close</button></div><div class="sheet-body" data-island="${k}"><p style="font-size:19px;font-weight:700;margin:2px 2px 6px">${t}</p><p style="font-size:16px;line-height:1.5;margin:4px 2px 18px">${p}</p>${b ? `<button class="btn" data-act="island-link">${b}</button>` : ''}</div>`);
  }
  async function linkNow() {
    if (linking || !linkKey) return; linking = true; const key = linkKey; show('wait');
    let k = 'done';
    try { await ask('/setup', key, { ...setup(), first: true }); put(KEY_AT, key); }
    catch (e) { const a = await allowed(); k = /island 401/.test(e.message) ? 'old' : a === 'denied' || a === 'prompt' ? a : 'off'; }
    linking = false;
    const open = document.querySelector('[data-island]');
    if (k === 'done') { if (open) closeSheet(); toast('Island is linked'); setTimeout(() => fetchNew(key), 1500); }
    else if (open) show(k); else toast(SAY[k][0]);
  }
  ACTIONS['island-link'] = linkNow;
  function takeLink() {
    const m = /^#island=([0-9a-f]{48})$/.exec(location.hash); if (!m) return;
    history.replaceState(history.state, '', location.pathname + location.search); linkKey = m[1];
    whenOpen(async () => { if (/prompt|denied/.test(await allowed())) show('start'); else { show('wait'); linkNow(); } });
  }
  const look = () => { if (!document.hidden) { fetchNew(get(KEY_AT)); setTimeout(() => { if (!document.hidden) fetchNew(get(KEY_AT)); }, 7000); } }; // (twice: an entry waits 6 seconds in Island for Undo)
  const begin = () => checked.then(() => setTimeout(() => { takeLink(); look(); }, 300));
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', begin); else begin();
  document.addEventListener('visibilitychange', look); window.addEventListener('hashchange', takeLink);
  window.IslandLink = { look, fetchNew };
})();
