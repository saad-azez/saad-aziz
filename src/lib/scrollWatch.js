/**
 * Development only (startSmoothScroll): a line in the console when the page does not scroll as it is asked to, and
 * nothing otherwise. It only watches; it never touches the scroll.
 *
 *   [scroll] stuck    the wheel has asked for ASKED px in HELD ms or more and the page has not moved: where, and what had
 *                     it (Lenis stopped or locked, or something cancelling the wheel)
 *   [scroll] hitch    one frame took over HITCH ms while the page was moving: the browser was busy
 */
const HELD = 220, ASKED = 60, HITCH = 120;

export function watchScroll(getLenis) {
  let y = window.scrollY, since = performance.now(), asked = 0, last = since, wheelAt = 0, cancelled = false, told = false;
  const where = () => document.elementFromPoint(window.innerWidth / 2, window.innerHeight / 2)?.closest('section, header, footer')?.id || 'page';
  // (Its own scrolling panels, a pinch, and a sideways swipe are not the page's.)
  window.addEventListener('wheel', event => {
    if (event.ctrlKey || Math.abs(event.deltaX) > Math.abs(event.deltaY) || event.target.closest?.('[data-lenis-prevent]')) return;
    const max = document.documentElement.scrollHeight - window.innerHeight;
    if ((event.deltaY < 0 && window.scrollY <= 1) || (event.deltaY > 0 && window.scrollY >= max - 1)) return;
    const now = performance.now();
    if (now - wheelAt > 200) { since = now; asked = 0; }
    wheelAt = now;
    asked += event.deltaY;
    // (With Lenis every wheel turn is cancelled, and eased: only without it is that a sign.)
    cancelled = event.defaultPrevented && !getLenis();
  }, { passive: true });
  const frame = now => {
    const gap = now - last, at = window.scrollY;
    last = now;
    if (gap > HITCH && document.visibilityState === 'visible' && now - wheelAt < 400) console.warn(`[scroll] hitch: ${Math.round(gap)}ms in one frame at ${Math.round(at)}px (${where()})`);
    if (Math.abs(at - y) >= 1) { y = at; since = now; asked = 0; told = false; }
    else if (!told && now - since > HELD && Math.abs(asked) > ASKED && now - wheelAt < 100) {
      told = true;
      const lenis = getLenis();
      console.warn(`[scroll] stuck at ${Math.round(at)}px (${where()}): asked for ${Math.round(asked)}px over ${Math.round(now - since)}ms. ${lenis?.isStopped ? 'Lenis is stopped' : lenis?.isLocked ? 'Lenis is locked by a glide' : cancelled ? 'something cancelled the wheel' : 'nothing is holding it'}.`);
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
