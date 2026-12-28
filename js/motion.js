'use strict';
/* 14 Dec 2026, the engine (the same file in Teacher and Budget). With motion.css it is the one place that decides how things move.
   - Motion.ask(): the iPhone "Discard changes?" choice at the bottom. Used when a form with typed data would close by a swipe,
     a tap outside or the phone's Back. Only Save or Cancel close such a form without asking.
   - Motion.guard(el): while a pop-up is open, a swipe on it never moves the page behind it (the cause of "History swipes down
     instead" in Budget). Lists inside the pop-up still scroll; at their end the swipe stops there.
   - Motion.band(dy): how far a form with typed data gives when you pull it: a little, with growing resistance, then it springs back. */
(function () {
  const M = window.Motion = window.Motion || {};
  M.band = (dy) => 64 * (1 - Math.exp(-Math.max(0, dy) / 110));
  let asking = null;
  M.ask = function (title, text, yes) {
    if (asking) return asking;
    asking = new Promise((res) => {
      const w = document.createElement('div'); w.className = 'mo-ask';
      w.innerHTML = `<div class="mo-ask-s"></div><div class="mo-ask-b" role="dialog" aria-modal="true"><div class="mo-ask-box"><b>${title || 'Discard changes?'}</b><span>${text || 'What you typed in this form will be lost.'}</span><button type="button" data-v="1" class="red">${yes || 'Discard'}</button></div><div class="mo-ask-box"><button type="button" data-v="0">Keep editing</button></div></div>`;
      document.body.appendChild(w);
      void w.offsetHeight; requestAnimationFrame(() => w.classList.add('show'));
      let lay = null; const done = (v) => { if (window.Layers) Layers.drop(lay); w.classList.remove('show'); setTimeout(() => w.remove(), 340); asking = null; res(v); };
      if (window.Layers) lay = Layers.add(() => done(false), { el: w }); // Back = Keep editing
      w.addEventListener('click', (e) => { e.stopPropagation(); e.preventDefault(); const b = e.target.closest('button'); if (b) done(b.dataset.v === '1'); else if (e.target.classList.contains('mo-ask-s')) done(false); }, true);
      w.addEventListener('touchmove', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });
    });
    return asking;
  };
  // can this element scroll further in the direction of the finger? (dy > 0 = finger moves down = content scrolls up)
  const canScroll = (n, dx, dy) => {
    const c = getComputedStyle(n);
    if (Math.abs(dy) >= Math.abs(dx)) {
      if (!/(auto|scroll)/.test(c.overflowY) || n.scrollHeight <= n.clientHeight + 1) return false;
      return dy > 0 ? n.scrollTop > 0 : n.scrollTop + n.clientHeight < n.scrollHeight - 1;
    }
    if (!/(auto|scroll)/.test(c.overflowX) || n.scrollWidth <= n.clientWidth + 1) return false;
    return dx > 0 ? n.scrollLeft > 0 : n.scrollLeft + n.clientWidth < n.scrollWidth - 1;
  };
  M.guard = function (el) {
    if (!el || el._moGuard) return; el._moGuard = 1;
    let x0 = 0, y0 = 0, ok = null;
    el.addEventListener('touchstart', (e) => { const t = e.touches[0]; x0 = t.clientX; y0 = t.clientY; ok = null; }, { passive: true });
    el.addEventListener('touchmove', (e) => {
      if (e.touches.length > 1 || !e.cancelable) return;
      const t = e.touches[0], dx = t.clientX - x0, dy = t.clientY - y0;
      if (ok === null) { // decided once per swipe, from where it started
        if (Math.abs(dx) < 3 && Math.abs(dy) < 3) return;
        ok = Math.abs(dx) > Math.abs(dy) && !!(e.target.closest && e.target.closest('input, textarea, [contenteditable]')); // sideways in a field moves the cursor
        if (!ok) for (let n = e.target; n && n !== el.parentNode; n = n.parentNode) { if (n.nodeType === 1 && (n.matches('input[type="range"]') || canScroll(n, dx, dy))) { ok = true; break; } }
      }
      if (!ok) e.preventDefault(); // nothing inside can take this swipe: it ends here instead of moving the page behind
    }, { passive: false });
  };
})();
