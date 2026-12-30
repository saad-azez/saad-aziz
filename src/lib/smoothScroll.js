import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import gsap from 'gsap';
import { reducedMotion } from '../brand/motion.js';

/**
 * Smooth scrolling, with Lenis.
 *
 * The wheel no longer jumps the page a notch at a time: Lenis eases the real
 * window scroll toward where the wheel sends it, so everything the site
 * scrubs against `window.scrollY` — the rope leaving the word, the coin, the
 * ring — glides with it. It runs on GSAP's ticker, before anything else that
 * reads the scroll, so a frame never sees a stale position. Touch keeps the
 * device's own scrolling. Nothing is started for a reader who asked for less
 * motion; `scrollToY` then scrolls the plain way.
 *
 * Anything that scrolls the page by itself goes through here, so it moves with
 * Lenis rather than against it. Nothing ever holds the page still under the reader's wheel; the one thing that takes
 * the page along is the coin's jump (`carry`), which is always moving, is over in about a second, and lets go at once
 * for a reader who turns back.
 */

let lenis = null;
/** What is moving the page by itself: `{ way, until, coin }`, or null. `way` (±1) the way it goes, `until` when it is over (ms). */
let glide = null;
const gliding = () => {
  if (glide && performance.now() > glide.until) {
    if (glide.coin) tail = { way: glide.way, until: glide.until + TAIL.most };
    glide = null;
  }
  return glide;
};
/** Whether a finger is on the screen. */
let finger = false;
const onFinger = event => {
  finger = event.touches.length > 0;
  // (The page is the finger's at once, whatever was moving it.)
  if (event.type === 'touchstart') glide = null;
};
/**
 * After the coin's jump: what is left of the flick that sent it (a trackpad goes on sending it long after the fingers
 * have lifted, weaker and weaker) is let run out, so it does not take the page straight on from where they landed. Only
 * that: a turn as strong as `fresh` of the flick's strongest, or after `gap` ms of quiet, is a new one and the reader's;
 * and for `most` ms at the longest.
 */
let tail = null;
const TAIL = { fresh: .55, gap: 140, most: 1100 };
/** The wheel's turns as they come: when the last was, its strength, and the strongest since it was last quiet. */
const stream = { at: 0, last: 0, peak: 0 };
/** How long a link's own glide is given, if it does not say (ms). */
const LINK_GLIDE = 2500;
/**
 * How much of the way to the target the page moves each frame, at 60 fps.
 * Higher follows the wheel more tightly; lower glides more but trails the hand.
 * A light ease keeps wheel steps continuous through the rope's tight bends.
 */
export const SMOOTHING = .1;

const tickScroll = time => lenis?.raf(time * 1000);

/** The Lenis instance, or null (for scrollWatch). */
export function getLenis() {
  return lenis;
}

/** Whether the page's scroll is already eased: anything scrubbed against it should follow it directly. */
export function smoothScrolling() {
  return Boolean(lenis);
}

export function startSmoothScroll() {
  if (lenis || reducedMotion) return lenis;
  lenis = new Lenis({ lerp: SMOOTHING, wheelMultiplier: 1, smoothWheel: true, syncTouch: false, autoRaf: false, virtualScroll: heard });
  // Always advance the page before the WebGL scenes read its position.
  gsap.ticker.add(tickScroll, false, true);
  gsap.ticker.lagSmoothing(0);
  for (const type of ['touchstart', 'touchend', 'touchcancel']) window.addEventListener(type, onFinger, { passive: true, capture: true });
  if (import.meta.env.DEV) import('./scrollWatch.js').then(({ watchScroll }) => watchScroll(getLenis));
  return lenis;
}

if (import.meta.hot) import.meta.hot.dispose(() => {
  gsap.ticker.remove(tickScroll);
  lenis?.destroy();
  lenis = null;
});

/** Lenis's say on each turn of the wheel: false while the page is being carried the way it is turned anyway. */
function heard({ deltaY, event }) {
  if (!event.type.includes('wheel') || event.ctrlKey || !deltaY) return true;
  const now = performance.now(), turn = Math.abs(deltaY), quiet = now - stream.at > TAIL.gap;
  const dying = !quiet && turn < stream.peak * TAIL.fresh && turn <= stream.last * 1.25;
  Object.assign(stream, { at: now, last: turn, peak: quiet ? turn : Math.max(turn, stream.peak) });
  if (!gliding()) {
    if (!tail) return true;
    if (dying && Math.sign(deltaY) === tail.way && now < tail.until) {
      if (event.cancelable) event.preventDefault();
      return false;
    }
    tail = null;
    return true;
  }
  if (glide.coin && Math.sign(deltaY) === glide.way) {
    if (event.cancelable) event.preventDefault();
    return false;
  }
  // Turned back, or a link's glide taken over: the page is the reader's, from where it is.
  glide = null;
  return true;
}

/** Whether it is the reader's wheel that is moving the page just now (not a link, a finger, the keys or the rope). */
export function wheeling() {
  return lenis?.isScrolling === 'smooth' && !gliding();
}

/** Whether the page has someone or something else moving it: a finger on it, or a link's glide. */
export function pageHeld() {
  const now = gliding();
  return finger || Boolean(now && !now.coin);
}

/** Whether the coin's jump is carrying the page just now. */
export function carrying() {
  return Boolean(gliding()?.coin);
}

/**
 * The coin's jump, taking the page with it to `top` in `duration` s: on from the speed the wheel has it at, so there
 * is no hitch as it takes over, and to rest as the coin lands. (Or along a curve of its own, `easing`.)
 */
export function carry(top, duration, easing = null) {
  if (!lenis || lenis.isStopped) return;
  // (Lenis goes from where it last had the page, and not at all to where it thinks the page is already. A finger may have
  // moved it since.)
  if (Math.abs(lenis.scroll - window.scrollY) > 1 || lenis.targetScroll === top) lenis.reset();
  const way = top - lenis.scroll;
  if (Math.abs(way) < 1) return;
  const from = Math.max(0, Math.min(2.6, lenis.velocity * 60 * duration / way));
  tail = null;
  glide = { way: Math.sign(way), until: performance.now() + duration * 1000, coin: true };
  lenis.scrollTo(top, { force: true, duration, easing: easing ?? (k => from * k * (1 - k) ** 2 + k * k * (3 - 2 * k)) });
}

/**
 * A flick goes on moving the page after the finger has lifted, underneath anything the page does itself: the two pulled at
 * it at once, and an iPhone told the page now where the one had it, now where the other did. A page that cannot be
 * scrolled for a moment drops the flick; it is the page's own to move from then on.
 */
let stopping = 0;
export function stopFlick() {
  const { style } = document.documentElement;
  style.overflow = 'hidden';
  clearTimeout(stopping);
  stopping = setTimeout(() => { style.overflow = ''; }, 90);
}

/** Whether a link's glide is moving the page. */
export function linking() {
  const now = gliding();
  return Boolean(now && !now.coin);
}

/**
 * Keep the page where it is, at `top`, while something is played out in front of the reader (the coin breaking out from
 * under the stickers: DotStage stepWait), or let it go again (null). The section there is pinned, so nothing is seen to
 * stop: only the scroll does not run on to the next section meanwhile. A link still goes where it says, and ends it.
 */
let keptAt = null;
export function keepPage(top) {
  if (!lenis || (top == null && keptAt == null)) return;
  const { style } = document.documentElement;
  if (top == null) {
    keptAt = null;
    style.overflow = '';
    lenis.start();
    return;
  }
  if (keptAt == null) {
    glide = tail = null;
    clearTimeout(stopping);
    style.overflow = 'hidden';
    lenis.stop();
  }
  keptAt = top;
  if (Math.abs(window.scrollY - top) > 1) lenis.scrollTo(top, { immediate: true, force: true });
}

/** Whether the page is being kept (keepPage). */
export const pageKept = () => keptAt != null;

/** Hold the page still (while the loader is up), and let it go again. */
export function holdScroll(held) {
  if (!lenis) return;
  if (held) lenis.stop(); else lenis.start();
}

/**
 * Scroll to `top`: gliding unless `immediate`, as the plain page would without Lenis. A glide may take `duration` s
 * with `easing` (Lenis's own, by default). The reader's own wheel always wins: it takes the page back at once.
 */
export function scrollToY(top, { immediate = false, duration, easing } = {}) {
  keepPage(null);
  if (lenis) {
    glide = immediate ? null : { way: 0, until: performance.now() + (duration ? duration * 1000 : LINK_GLIDE), coin: false };
    lenis.scrollTo(top, { immediate, force: true, ...(duration ? { duration, easing } : {}) });
    return;
  }
  window.scrollTo({ top, behavior: immediate || reducedMotion ? 'instant' : 'smooth' });
}

/** Scroll to an element's top. */
export function scrollToElement(element) {
  keepPage(null);
  if (lenis) {
    glide = { way: 0, until: performance.now() + LINK_GLIDE, coin: false };
    lenis.scrollTo(element, { force: true });
    return;
  }
  element.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
}
