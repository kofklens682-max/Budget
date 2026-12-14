'use strict';
/* 14 Dec 2026: "Glass bending" and "Bend while scrolling" are removed (the glass is fixed: his "Soft + between" pick in t13glass.js).
   What stays: the box in Settings > Look that the switches "Open like iPhone" and "Sink behind pop-ups" (Teacher) are put in. */
(function () {
  const css = document.createElement('style');
  css.textContent = `.gb-row{display:block;padding:12px 16px 14px}.gb-row:empty{display:none}.gb-row small{display:block;color:#8E8E93;font-size:13px;margin:2px 0 10px}
.gb-live{display:flex;align-items:center;gap:12px;width:100%;margin-top:12px;padding-top:12px;border-top:.5px solid rgba(60,60,67,.14);text-align:left;font:inherit;background:none}
.gb-row > .gb-live:first-child{margin-top:0;padding-top:0;border-top:0}
.gb-live span{flex:1}.gb-live b{display:block;font-size:16px;font-weight:600}.gb-live small{margin:2px 0 0 !important}
.gb-sw{flex:none;width:51px;height:31px;border-radius:31px;background:rgba(120,120,128,.28);position:relative;transition:background .2s}
.gb-sw::after{content:"";position:absolute;top:2px;left:2px;width:27px;height:27px;border-radius:50%;background:#fff;box-shadow:0 2px 5px rgba(0,0,0,.22);transition:transform .2s cubic-bezier(.32,.72,0,1)}
.gb-sw.on{background:#34C759}.gb-sw.on::after{transform:translateX(20px)}`;
  document.head.appendChild(css);
  try { localStorage.removeItem('glass-bend'); localStorage.removeItem('glass-live'); } catch (e) { /* fine */ }
  window.GlassBend = { html: () => '<div class="gb-row" data-noswipe></div>' };
})();
