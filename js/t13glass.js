'use strict';
/* 13 Dec 2026: "Clear glass" (his pick from the audit page, like the iPhone Lock Screen clock). THE SAME FILE is in Teacher and Budget.
   The glass is a clear slab with rounded edges. For its size we work out, once, the height of that edge and from it:
   (1) how the page behind is bent near the edge (with a small color split, like real glass), (2) where the light hits
   (top-left and bottom-right edges) and (3) the soft shade where the curve turns away from the light.
   The bending stays on while a page scrolls, like on iPhone. */
(function () {
  // 14 Dec (his pick "Soft + between glass"): a clear bend at the edge, no rainbow (one bending pass instead of three: a third of the work)
  const PB = { tint: 'linear-gradient(180deg, rgba(255,255,255,.246), rgba(255,255,255,.106))', blur: 2.52, sat: 1.6, bevel: 19.4, disp: 41, chroma: 0, spec: 1.6, shade: 0.12, rim: 1, // 13 Dec (he: "the edges are a bit dark, make them brighter")
    shadow: '0 0 0 .5px rgba(0,0,0,.10), 0 2px 5px rgba(0,0,0,.06), 0 12px 30px rgba(0,0,0,.16)' };
  const NS = 'http://www.w3.org/2000/svg';
  let defs = null; const CACHE = {};
  const svgDefs = () => {
    if (defs) return defs;
    const s = document.createElementNS(NS, 'svg'); s.setAttribute('width', '0'); s.setAttribute('height', '0'); s.setAttribute('aria-hidden', 'true'); s.style.position = 'absolute';
    defs = document.createElementNS(NS, 'defs'); s.appendChild(defs); document.body.appendChild(s); return defs;
  };
  function maps(w, h, r, Q) {
    const P = Q || PB, key = [w, h, r, P.name || 'bar'].join('|'); if (CACHE[key]) return CACHE[key];
    const mk = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
    const cd = mk(), cs = mk(), ch = mk(), xd = cd.getContext('2d'), xs = cs.getContext('2d'), xh = ch.getContext('2d');
    const D = xd.createImageData(w, h), Sp = xs.createImageData(w, h), Sh = xh.createImageData(w, h);
    const b = P.bevel, nrm = (a) => { const l = Math.hypot(a[0], a[1], a[2]); return [a[0] / l, a[1] / l, a[2] / l]; };
    const L1 = nrm([-0.55, -0.75, 0.6]), L2 = nrm([0.55, 0.75, 0.5]), H1 = nrm([L1[0], L1[1], L1[2] + 1]), H2 = nrm([L2[0], L2[1], L2[2] + 1]);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const px = x + 0.5, py = y + 0.5, cx = Math.min(Math.max(px, r), w - r), cy = Math.min(Math.max(py, r), h - r);
      let dx = px - cx, dy = py - cy, d; const len = Math.hypot(dx, dy);
      if (len > 0) { d = r - len; dx /= len; dy /= len; } else { const m = Math.min(px, w - px, py, h - py); d = m; dx = m === px ? -1 : m === w - px ? 1 : 0; dy = m === py ? -1 : m === h - py ? 1 : 0; }
      const i = (y * w + x) * 4; let ox = 0, oy = 0;
      if (d < b && d >= 0) {
        const t = 1 - d / b, m = 1 - Math.sqrt(Math.max(0, 1 - t * t));
        ox = -dx * m; oy = -dy * m;
        const N = nrm([dx * t, dy * t, Math.sqrt(Math.max(0.02, 1 - t * t))]);
        const s1 = Math.pow(Math.max(0, N[0] * H1[0] + N[1] * H1[1] + N[2] * H1[2]), 22), s2 = Math.pow(Math.max(0, N[0] * H2[0] + N[1] * H2[1] + N[2] * H2[2]), 22);
        let sp = P.spec * (s1 + 0.6 * s2) * Math.min(1, t * 1.6);
        if (d < 1.4) sp += P.rim * (0.3 + 0.7 * Math.abs(dx * -0.6 + dy * -0.8)) * (1 - d / 1.4);
        const lit = N[0] * L1[0] + N[1] * L1[1] + N[2] * L1[2], sh = P.shade * Math.max(0, 0.75 - lit) * t;
        Sp.data[i] = Sp.data[i + 1] = Sp.data[i + 2] = 255; Sp.data[i + 3] = Math.min(255, sp * 255);
        Sh.data[i] = Sh.data[i + 1] = 20; Sh.data[i + 2] = 30; Sh.data[i + 3] = Math.min(255, sh * 255);
      }
      D.data[i] = Math.max(0, Math.min(255, 128 + ox * 127)); D.data[i + 1] = Math.max(0, Math.min(255, 128 + oy * 127)); D.data[i + 2] = 128; D.data[i + 3] = 255;
    }
    xd.putImageData(D, 0, 0); xs.putImageData(Sp, 0, 0); xh.putImageData(Sh, 0, 0);
    return (CACHE[key] = { disp: cd.toDataURL(), spec: cs.toDataURL(), shade: ch.toDataURL() });
  }
  function filterFor(id, M, w, h) {
    const S = PB.disp, C = PB.chroma, f = document.createElementNS(NS, 'filter');
    f.setAttribute('id', id); ['x', 'y'].forEach((a) => f.setAttribute(a, '0')); f.setAttribute('width', '100%'); f.setAttribute('height', '100%'); f.setAttribute('color-interpolation-filters', 'sRGB');
    if (!C) { f.innerHTML = `<feImage href="${M.disp}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" result="m"/><feDisplacementMap in="SourceGraphic" in2="m" scale="${S}" xChannelSelector="R" yChannelSelector="G"/>`; return f; } // no rainbow: one pass
    f.innerHTML = `<feImage href="${M.disp}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" result="m"/>
      <feDisplacementMap in="SourceGraphic" in2="m" scale="${S}" xChannelSelector="R" yChannelSelector="G" result="d1"/><feColorMatrix in="d1" type="matrix" values="1 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0" result="r"/>
      <feDisplacementMap in="SourceGraphic" in2="m" scale="${S * (1 + C)}" xChannelSelector="R" yChannelSelector="G" result="d2"/><feColorMatrix in="d2" type="matrix" values="0 0 0 0 0 0 1 0 0 0 0 0 0 0 0 0 0 0 1 0" result="g"/>
      <feDisplacementMap in="SourceGraphic" in2="m" scale="${S * (1 + 2 * C)}" xChannelSelector="R" yChannelSelector="G" result="d3"/><feColorMatrix in="d3" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 1 0 0 0 0 0 1 0" result="b"/>
      <feBlend in="r" in2="g" mode="screen" result="rg"/><feBlend in="rg" in2="b" mode="screen"/>`;
    return f;
  }
  // make one element clear glass; returns a function to call when it changes size
  window.T13Glass = function (el, name) {
    const P = PB, id = 't13g-' + name; let lens = '', base = `blur(${P.blur}px) saturate(${P.sat})`, size = '';
    const set = (withLens) => { const v = withLens && lens ? `${base} url(#${id})` : base; el.style.setProperty('backdrop-filter', v, 'important'); el.style.setProperty('-webkit-backdrop-filter', base, 'important'); };
    const build = () => {
      const w = Math.round(el.offsetWidth), h = Math.round(el.offsetHeight); if (!w || !h || w + 'x' + h === size) return; size = w + 'x' + h;
      const r = Math.min(h / 2, w / 2, parseFloat(getComputedStyle(el).borderTopLeftRadius) || h / 2), M = maps(w, h, Math.round(r));
      const d = svgDefs(), old = d.querySelector('#' + id); if (old) old.remove(); d.appendChild(filterFor(id, M, w, h)); lens = id;
      el.style.setProperty('background', `url(${M.spec}) 0 0 / 100% 100% no-repeat, url(${M.shade}) 0 0 / 100% 100% no-repeat, ${P.tint}`, 'important');
      el.style.setProperty('box-shadow', P.shadow, 'important');
      el.style.setProperty('border', '0', 'important');
      set(!moving);
    };
    let moving = false, mt = 0;
    const move = () => { if (!moving) { moving = true; set(false); } clearTimeout(mt); mt = setTimeout(() => { moving = false; set(true); }, 180); };
    // 13 Dec (he could not see the glass): the bending now stays on while the page scrolls, like on iPhone.
    // (window.T13_LENS_STILL = true switches it off while moving again, if a phone ever scrolls slower with it)
    if (window.T13_LENS_STILL) document.addEventListener('scroll', move, { capture: true, passive: true });
    if ('ResizeObserver' in window) new ResizeObserver(() => requestAnimationFrame(build)).observe(el);
    const idle = window.requestIdleCallback || ((f) => setTimeout(f, 300));
    idle(build, { timeout: 1500 });
    return build;
  };

  /* 13 Dec (he: "the circle I drag between the tabs should be 3D too, with volume"): the chosen-tab pill becomes a small
     raised glass lens: light on the top-left rim, a soft shade on the bottom-right curve, its color glowing through, and a
     small shadow under it. Drawn once for its size (no work while it moves). */
  const PV = { name: 'pill2', bevel: 13, spec: 1.9, shade: 0.1, rim: 1 }; // 13 Dec (he: "not that dark, brighter")
  window.T13Volume = function (el, color) {
    let size = '';
    const build = () => {
      const w = Math.round(el.offsetWidth), h = Math.round(el.offsetHeight); if (!w || !h || w + 'x' + h === size) return; size = w + 'x' + h;
      const r = Math.min(h / 2, w / 2, parseFloat(getComputedStyle(el).borderTopLeftRadius) || h / 2), M = maps(w, h, Math.round(r), PV);
      el.style.setProperty('background', `url(${M.spec}) 0 0 / 100% 100% no-repeat, url(${M.shade}) 0 0 / 100% 100% no-repeat, radial-gradient(120% 95% at 50% 15%, rgba(255,255,255,.92), color-mix(in srgb, ${color} 8%, rgba(255,255,255,.7)) 60%, color-mix(in srgb, ${color} 16%, rgba(255,255,255,.55)))`, 'important');
      el.style.setProperty('box-shadow', `0 0 0 .5px color-mix(in srgb, ${color} 22%, rgba(0,0,0,.05)), 0 4px 10px -3px color-mix(in srgb, ${color} 28%, rgba(0,0,0,.10)), inset 0 1px 1px rgba(255,255,255,.9)`, 'important');
    };
    let t = 0; // while it stretches during a drag, the picture just scales; it is drawn again once the size settles
    if ('ResizeObserver' in window) new ResizeObserver(() => { clearTimeout(t); t = setTimeout(build, 160); }).observe(el);
    requestAnimationFrame(build);
    drop(el);
    return build;
  };

  /* 13 Dec (he: "it should bubble a little, like a real drop of water when you drag it"): the pill is a little spring.
     Press: it swells a bit. Drag: it swells more and stretches in the direction it moves, the faster the more.
     Let go: it settles back with a small jelly wobble. Only the CSS 'scale' is used, so the app's own movement (transform) is untouched. */
  function drop(ind) {
    const bar = ind.parentElement; if (!bar || ind._t13drop) return; ind._t13drop = 1;
    let sx = 1, sy = 1, vx = 0, vy = 0, tx = 1, ty = 1, raf = 0, down = null, lastX = 0, lastT = 0, stretch = 0;
    // 14 Dec (he): wider to the sides, and a small wobble you can see and feel, never a bouncing bubble
    const D = { press: 1.3, drag: 1.42, max: 0.1, k: 0.14, damp: 0.68, fade: 0.88, kick: 0.012 }; // settles in ~0.4 s with one small dip (~5%)
    const loop = () => {
      stretch *= D.fade; // the stretch fades when the finger slows down
      const gx = tx + (down && down.moved ? stretch : 0), gy = ty - (down && down.moved ? stretch * 0.4 : 0);
      // it grows toward the middle of the bar: at the first or last tab it never pokes out past the bar's edge
      // ('scale' works outside the app's own sliding transform, so the point it grows from is put where the pill really is now)
      const m = new DOMMatrixReadOnly(getComputedStyle(ind).transform), w = ind.offsetWidth, at = m.m41 + ind.offsetLeft;
      const f = Math.max(0, Math.min(1, (at + w / 2 - 6) / Math.max(1, bar.clientWidth - 12)));
      ind.style.transformOrigin = `${(m.m41 + f * w).toFixed(1)}px 50%`;
      vx = (vx + (gx - sx) * D.k) * D.damp; vy = (vy + (gy - sy) * D.k) * D.damp; sx += vx; sy += vy;
      ind.style.scale = `${sx.toFixed(4)} ${sy.toFixed(4)}`;
      if (!down && Math.abs(sx - 1) < 0.002 && Math.abs(sy - 1) < 0.002 && Math.abs(vx) < 0.001 && Math.abs(vy) < 0.001) { ind.style.scale = ''; ind.style.transformOrigin = ''; sx = sy = 1; raf = 0; return; }
      raf = requestAnimationFrame(loop);
    };
    const go = () => { if (!raf) raf = requestAnimationFrame(loop); };
    bar.addEventListener('pointerdown', (e) => { if (e.button > 0) return; down = { id: e.pointerId, x0: e.clientX, moved: false }; lastX = e.clientX; lastT = e.timeStamp; tx = D.press; ty = 1.02; go(); }, { passive: true }); // 13 Dec (he): a press stretches it to the sides
    bar.addEventListener('pointermove', (e) => {
      if (!down || e.pointerId !== down.id) return;
      if (!down.moved && Math.abs(e.clientX - down.x0) > 6) { down.moved = true; tx = D.drag; ty = 1.05; } // dragging: a bit more
      const dt = Math.max(8, e.timeStamp - lastT), v = Math.abs(e.clientX - lastX) / dt; lastX = e.clientX; lastT = e.timeStamp;
      stretch = Math.max(stretch, Math.min(D.max, v * D.max * 0.7)); go();
    }, { passive: true });
    const up = (e) => { if (!down || (e.pointerId !== undefined && e.pointerId !== down.id)) return; down = null; tx = 1; ty = 1; vx -= D.kick; vy += D.kick * 0.75; go(); };
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((t) => bar.addEventListener(t, up, { passive: true }));
    window.addEventListener('pointerup', up, { passive: true });
  }
})();
