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
      const r = await fetch(AT + path, o);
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

  let busy = false;
  async function fetchNew(key) {
    if (busy || !key) return; busy = true;
    try {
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

  async function takeLink() {
    const m = /^#island=([0-9a-f]{48})$/.exec(location.hash); if (!m) return;
    history.replaceState(history.state, '', location.pathname + location.search);
    try { await ask('/setup', m[1], { ...setup(), first: true }); put(KEY_AT, m[1]); whenOpen(() => toast('Island is linked')); fetchNew(m[1]); }
    catch (e) { whenOpen(() => toast('Island did not answer. If Chrome asks, tap Allow, then link again')); }
  }
  const look = () => { if (!document.hidden) { fetchNew(get(KEY_AT)); setTimeout(() => { if (!document.hidden) fetchNew(get(KEY_AT)); }, 7000); } }; // (twice: an entry waits 6 seconds in Island for Undo)
  const begin = () => checked.then(() => setTimeout(() => { takeLink(); look(); }, 300));
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', begin); else begin();
  document.addEventListener('visibilitychange', look); window.addEventListener('hashchange', takeLink);
  window.IslandLink = { look, fetchNew };
})();
