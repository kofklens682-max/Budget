'use strict';
/* 13 Dec 2026 (trial): D9 soft fade at the bottom + his pick "Clear glass" for the tab bar (t13glass.js, the same file as in Teacher) */
(function () {
  const go = () => {
    if (!document.querySelector('.t13-fade')) { const f = document.createElement('div'); f.className = 't13-fade'; f.setAttribute('aria-hidden', 'true'); document.body.appendChild(f); }
    const bar = document.getElementById('tabs'); if (bar && window.T13Glass && !bar._t13 && T13_NEW()) { bar._t13 = 1; document.documentElement.classList.add('t13-glass'); T13Glass(bar, 'tabs'); const ind = bar.querySelector('.tab-ind'); if (ind && window.T13Volume) T13Volume(ind, (getComputedStyle(document.documentElement).getPropertyValue('--accent') || '#34C759').trim()); }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(go, 0)); else setTimeout(go, 0);
})();

/* 13 Dec (he: "the new glass must be optional"): Settings > Tab bar: "New glass" or "Classic" (the glass of before). Kept on this
   phone. Changing it reopens the app once, so everything is drawn fresh. */
function T13_NEW() { try { return localStorage.getItem('budget-glass-style') !== 'classic'; } catch (e) { return true; } }
document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('[data-act="set-gstyle"]'); if (!b) return;
  e.preventDefault(); e.stopPropagation();
  const v = b.dataset.v; if ((v === 'new') === T13_NEW()) return;
  try { localStorage.setItem('budget-glass-style', v); } catch (err) { /* stays */ }
  b.parentElement.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
  const th = b.parentElement.querySelector('.seg-thumb'); if (th) th.style.setProperty('--i', v === 'new' ? 0 : 1);
  setTimeout(() => location.reload(), 300);
}, true);
