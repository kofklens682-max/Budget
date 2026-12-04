'use strict';
/* "Update" button in Settings (17 Nov 2026, redone 4 Dec 2026). Any element with data-appupdate gets the newest version and reloads at once,
   so you do not have to close the app. Your data is not touched (it lives in the phone, not in the app files). The same file is used by Teacher and Budget.

   4 Dec (user: "it loads and then it stops, it doesn't update"). Cause: when the app is opened, the phone already downloads a new version by
   itself and keeps it for the next time you leave the app. Pressing Update then asked the website again, found nothing newer than what was
   already downloaded, and stopped, while the screen still showed the old version. Now the button first checks whether the screen is older than
   the downloaded version (another service worker took over since this page was opened) and reloads into it. It also waits for a download that
   is still going, pushes a waiting version in, and never hangs on the backup step before the reload. */
(function () {
  if (!('serviceWorker' in navigator)) return;
  const SW = navigator.serviceWorker;
  const startCtl = SW.controller; // the version that drew this screen
  let busy = false, reloading = false;
  const say = (b, t) => { const s = b && b.querySelector('small, .row-sub'); if (s) s.textContent = t; };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const newer = () => !!SW.controller && SW.controller !== startCtl; // a newer version is running the app already, only this screen is old

  function reloadNow(b) {
    if (reloading) return; reloading = true; say(b, 'Opening the new version…');
    const go = () => { try { location.reload(); } catch (e) { location.href = location.pathname; } };
    let k = null; try { k = window.keepNow; } catch (e) { /* none */ }
    if (typeof k !== 'function') return setTimeout(go, 200);
    Promise.race([Promise.resolve().then(() => k()), wait(2500)]).then(go, go); // a backup copy first, but never wait more than 2.5 s
  }

  // the new worker takes over (it skips waiting by itself, or after our message): reload when the button asked for it
  let wanted = null;
  SW.addEventListener('controllerchange', () => { if (wanted) reloadNow(wanted); });

  async function run(b) {
    if (busy || reloading) return; busy = true;
    const done = (t) => { say(b, t); busy = false; wanted = null; };
    try {
      if (location.protocol !== 'https:') return done('Updates work in the installed app, not on this test page');
      say(b, 'Checking…');
      if (newer()) return reloadNow(b); // already downloaded earlier: just open it
      const reg = await SW.getRegistration();
      if (!reg) return done('No update service found. Close the app and open it again.');
      wanted = b;
      const push = () => { if (reg.waiting) try { reg.waiting.postMessage({ type: 'SKIP_WAITING' }); } catch (e) { /* none */ } };
      push(); // a version that was already waiting
      try { await Promise.race([reg.update(), wait(15000)]); } catch (e) { if (newer()) return reloadNow(b); return done('Could not check. Check your internet and press again.'); }
      if (newer()) return reloadNow(b);
      if (reg.installing || reg.waiting) {
        say(b, 'Downloading the new version…');
        for (let i = 0; i < 90 && !reloading; i++) { // up to 45 s
          push(); await wait(500);
          if (newer()) return reloadNow(b);
          if (!reg.installing && !reg.waiting && reg.active && reg.active !== startCtl) return reloadNow(b); // active but did not take over this page
        }
        if (!reloading) done('Still downloading. Check your internet and press again.');
        return;
      }
      if (reg.active && startCtl && reg.active !== startCtl) return reloadNow(b); // a newer version is active, the screen is old
      done('You have the newest version');
    } catch (e) { if (newer()) return reloadNow(b); done('Could not check. Check your internet and press again.'); }
  }
  document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('[data-appupdate]'); if (b) { e.preventDefault(); run(b); } });
})();
