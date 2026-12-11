'use strict';
/* 11 Dec 2026 (user: "Delete goal doesn't respond, I have to tap two or three times, and other buttons too").
   On an Android phone the browser sometimes swallows a tap: the first touch only stops a scroll that is still gliding
   (after a flick down to the bottom of a pop-up), or the finger moves a few pixels. Then no click comes at all.
   Here: a short, still touch on a button that ends WITHOUT a click presses that button once. A tap that did click
   (even one the app itself ignored on purpose, like the end of a swipe) is left alone, so nothing is pressed twice. */
(() => {
  const SEL = 'button, [data-act], [role="button"]';
  // controls with their own touch handling (sliders, steppers, the tab bar, day pickers) and form fields
  const SKIP = 'input, textarea, select, label, a[href], .seg, .blk-days, .tbtn, [data-step], .tabs, .wstrip, .lock, .no-tapfix';
  let d = null, clickedAt = -1;
  window.addEventListener('click', () => { clickedAt = performance.now(); }, true); // runs before any handler that stops the click
  document.addEventListener('pointerdown', (e) => {
    d = null;
    if (e.pointerType !== 'touch' || !e.isPrimary || !e.target.closest) return;
    const b = e.target.closest(SEL);
    if (!b || b.disabled || e.target.closest(SKIP)) return;
    d = { b, id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() };
  }, { capture: true, passive: true });
  document.addEventListener('pointercancel', (e) => { if (d && e.pointerId === d.id) d = null; }, true); // the touch became a scroll
  document.addEventListener('pointerup', (e) => {
    const s = d; d = null;
    if (!s || e.pointerId !== s.id) return;
    if (Math.hypot(e.clientX - s.x, e.clientY - s.y) > 12 || performance.now() - s.t > 650) return; // a drag or a long press
    setTimeout(() => {
      if (clickedAt >= s.t) return; // the click came: all good
      const b = s.b, r = b.getBoundingClientRect();
      if (!b.isConnected || b.disabled || !r.width || !r.height) return;
      b.click();
    }, 160);
  }, { capture: true, passive: true });
})();
