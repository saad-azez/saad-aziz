/**
 * The screen's height for everything pinned or drawn on it: the full height,
 * with the browser's bars out of the way (CSS `100vh`, the large viewport).
 *
 * On a phone the address bar comes and goes as the reader scrolls, and
 * `window.innerHeight` with it. Anything sized or laid out from that changes
 * size mid-scroll (a canvas stretched, a pinned screen with a strip of the page
 * showing under it, the scroll's choreography jumping). So the pinned screen
 * (Journey.css), the canvases (Hero.css, Stage.css) and the code that draws on
 * them and paces the scroll all take this one height instead, which never moves
 * with the bars; what has to stay in sight keeps clear of the bars' strip at
 * the bottom (`barInset`, CSS `100vh - 100svh`).
 */
let full = null;
let small = null;
/**
 * The two heights, read once and kept until the window is resized: they are asked for every frame, and reading
 * an element's size makes the browser finish any layout it has pending. (Neither moves with the bars.)
 */
let fullHeight = 0;
let smallHeight = 0;
let pageHeightNow = 0;
if (typeof window !== 'undefined') window.addEventListener('resize', () => { fullHeight = smallHeight = pageHeightNow = 0; }, { passive: true });

function probe(height) {
  const el = document.createElement('div');
  el.setAttribute('aria-hidden', 'true');
  el.style.cssText = `position:fixed;left:0;top:0;width:0;height:${height};visibility:hidden;pointer-events:none`;
  document.body.append(el);
  return el;
}

/** The full screen height (px): CSS 100vh. */
export function viewHeight() {
  full ??= probe('100vh');
  if (!fullHeight) fullHeight = full.offsetHeight;
  return fullHeight || window.innerHeight;
}

/** How much of the bottom of that the browser's bars can cover (px): CSS 100vh - 100svh. */
export function barInset() {
  small ??= probe('100svh');
  if (!smallHeight) smallHeight = small.offsetHeight;
  return Math.max(0, viewHeight() - (smallHeight || viewHeight()));
}

/**
 * Call `listener` when the screen itself changes size (a window resized, a phone turned over); returns the way to stop.
 * For whatever measures or lays out again on a resize: a phone says 'resize' over and over as its address bar slides,
 * in the middle of the scroll, and nothing here is laid out from what that changes.
 */
export function onScreenResize(listener) {
  let width = window.innerWidth, height = viewHeight();
  const heard = event => {
    const w = window.innerWidth, h = viewHeight();
    if (w === width && h === height) return;
    width = w; height = h;
    listener(event);
  };
  window.addEventListener('resize', heard);
  return () => window.removeEventListener('resize', heard);
}

/** The page's whole height (px), kept current without reading it every frame. */
let pageWatch = null;
export function pageHeight() {
  if (!pageWatch && typeof ResizeObserver !== 'undefined') {
    pageWatch = new ResizeObserver(() => { pageHeightNow = 0; });
    pageWatch.observe(document.documentElement);
  }
  if (!pageHeightNow) pageHeightNow = document.documentElement.scrollHeight;
  return pageHeightNow;
}

/**
 * How low the screen is, for the phone's layouts: `html[data-low~="700"]` where it is 700 px high or less with the bars
 * showing, and so on. In place of `@media (max-height: 700px)`, which is asked of the height as it is just now: an
 * iPhone's is 699 with its bars and well over 700 without, so the layout would change under the reader as they slid away.
 */
const LOW = [700, 670];
function markLow() {
  const height = viewHeight() - barInset();
  document.documentElement.dataset.low = LOW.filter(low => height <= low).join(' ');
}
if (typeof document !== 'undefined') {
  const start = () => { markLow(); onScreenResize(markLow); };
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start, { once: true });
}
