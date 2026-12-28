'use strict';
/* 28 Dec 2026 (user: "I tap the birthday, the month appears, I try to close it and the page below closes instead"). The same file in Teacher
   and Budget. Everything that opens ON TOP of a pop-up or a page (calendar, time wheels, a question, a menu, the passcode) registers here,
   and the phone's Back closes the top one only.
   - a new Chrome gives Back to a CloseWatcher: nothing in the history is touched;
   - where there is none, the history step that Back took away is put back and the top layer closes.
   Layers.add(close) -> a token; Layers.drop(token) when the layer closed by itself. { hold: true } = Back never closes it (passcode). */
(function () {
  const stack = [], hooks = [];
  const own = () => { try { return (typeof R !== 'undefined' && R && R.skipPop > 0) || (typeof sheetSkip !== 'undefined' && sheetSkip > 0) || (typeof sheet !== 'undefined' && sheet && sheet.going); } catch (e) { return false; } }; // a step the app itself took
  const watch = (L) => { if (L.hold || typeof CloseWatcher !== 'function') return; try { L.w = new CloseWatcher(); L.w.onclose = () => { L.w = null; shut(L); }; } catch (e) { L.w = null; } };
  function drop(L) { const i = stack.indexOf(L); if (i < 0) return; stack.splice(i, 1); const w = L.w; L.w = null; if (w) { w.onclose = null; w.destroy(); } }
  function shut(L) { if (!stack.includes(L)) return; drop(L); L.close(); }
  window.Layers = {
    add(close, o) { const L = { close, hold: !!(o && o.hold), el: o && o.el, st: history.state, w: null }; stack.push(L); watch(L); return L; },
    drop(L) { if (L) drop(L); },
    open: () => stack.length > 0,
    hook(fn) { hooks.push(fn); }, // the app's own steps inside a pop-up: fn() returns true when it took this Back
  };
  // this file is loaded FIRST: window calls its Back listeners in the order they were added, so this one runs before the app's own
  window.addEventListener('popstate', (e) => {
    stack.filter((x) => x.el && (!x.el.isConnected || x.el.classList.contains('out'))).forEach(drop); // gone from the screen in some other way
    const L = stack[stack.length - 1]; if (own()) return;
    if (!L) { if (hooks.some((f) => f())) e.stopImmediatePropagation(); return; }
    e.stopImmediatePropagation(); try { history.pushState(L.st, ''); } catch (x) { /* fine without */ }
    if (!L.hold) shut(L);
  }, true);
})();
