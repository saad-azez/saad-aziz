/**
 * The greeting's clock. Everything on it is worked out from the time alone, so it loops without a seam, and a film of it
 * can be drawn a frame at a time (Gadget.js `film`).
 */
export const LOOP = 8;
export const AT = { press: .5, throw: 1.28, pop: 1.62, catch: 2.08, yank: 2.52, fall: 3, land: 3.36, hat: 3.88, type: 4.5, wink: 6.25, back: 7.2, swap: 7.78 };
export const WORDS = 'happy new year!';
export const FORM = 1.15;              // seconds the dots take to become the words

export const wrap = t => ((t % LOOP) + LOOP) % LOOP;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); };

/** A knock at `at`, ringing until it dies: 0 before it, and by the next time round. */
export const ring = (t, at, fast, fade) => { const s = wrap(t - at); return Math.exp(-s * fade) * Math.sin(s * fast); };

/** What the screen says at `t`: `{ year, last }`, or `{ face, turn, dots, wave }`: the 7 turned over to a face, the
 * other digits' dots on their way to being the words (0 to 1), and a wave that runs through these as it winks. */
const FLICKER = ['6', 'sad', '6', 'sad', 'sad', '6u', 'sadu', '6', 'sad', '6', 'sadu', 'sad'];
export function screenAt(time) {
  const t = wrap(time);
  if (t < AT.press || t >= AT.swap) return { last: wrap(t + .25) % .7 < .42 ? '|' : '' };
  if (t < AT.throw) return { last: FLICKER[Math.floor((t - AT.press) / .08) % FLICKER.length] };
  if (t < AT.yank + .12) return { last: 'oh' };     // (It has seen the rope.)
  if (t < AT.land) return { last: (t - AT.yank) % .42 < .26 ? '|' : '' };
  if (t < AT.type) return { last: '7', flash: t < AT.land + .07 };
  const over = (t - AT.type) / .26, away = (AT.swap - t) / .16, turn = Math.min(1, Math.abs(1 - 2 * clamp(over)), Math.max(0, away));
  const wink = t - AT.wink;
  return {
    face: over < .5 ? '7' : wink > 0 && wink < .5 ? 'wink' : 'smile', turn: +turn.toFixed(3),
    dots: +(t < AT.back ? clamp((t - AT.type) / FORM) : clamp((AT.swap - t) / (AT.swap - AT.back))).toFixed(4),
    wave: wink > 0 && wink < .8 ? +(wink / .8).toFixed(3) : 0,
  };
}
