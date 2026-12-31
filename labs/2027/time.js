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
    face: over < .5 ? '7' : 'smile', turn: +turn.toFixed(3),
    dots: +(t < AT.back ? clamp((t - AT.type) / FORM) : clamp((AT.swap - t) / (AT.swap - AT.back))).toFixed(4),
    wave: wink > 0 && wink < .8 ? +(wink / .8).toFixed(3) : 0,
  };
}

/** Up to 1, a little past it, and settled. */
const spring = x => x <= 0 ? 0 : 1 - Math.exp(-9 * x) * Math.cos(17 * x);
/** Up over `rise` from `from`, and down again over `fall` by `to`. */
const during = (t, from, to, rise = .12, fall = rise) => smooth((t - from) / rise) * (1 - smooth((t - to + fall) / fall));

/**
 * How the face on the screen feels at `t`, all of it moving together. `x`, `y`: where it looks; `left`, `right`: how open the
 * eyes are; `pull`: how far the grin is stretched; `wide`, `tall`: its mouth, against its usual size; `lift`: the right cheek,
 * which takes the corner of the mouth and the scar up with it (down, below 0); `tilt`: of the whole; `glint`: the star.
 */
export function feelAt(time, kind) {
  const t = wrap(time), f = { x: 0, y: 0, left: 1, right: 1, pull: .75, wide: 1, tall: 1, lift: 0, tilt: 0, glint: 0 };
  if (kind === 'sad') {
    // It looks down at the key that did it; its lip trembles, and its cheek hangs.
    const p = t - AT.press, sob = Math.sin(p * 34);
    Object.assign(f, { x: .015 * sob, y: .07, left: .78, right: .7, wide: .9 + .07 * sob, tall: .86 + .16 * smooth(p / .6) - .05 * sob, lift: -.5 - .25 * sob, tilt: .05 * Math.sin(p * 21) });
  } else if (kind === 'oh') {
    // It sees the rope come from the right; gasps as the 6 jumps, looks up after it, shudders at the catch, and watches it go.
    const see = smooth((t - AT.throw) / .14), gasp = spring(t - AT.pop), up = during(t, AT.pop, AT.yank, .3, .12), caught = Math.max(0, t - AT.catch), shake = caught ? Math.exp(-caught * 5) * Math.sin(caught * 46) : 0, gone = smooth((t - AT.yank + .06) / .12);
    const wide = .72 + .36 * gasp;
    Object.assign(f, { x: .13 * see - .05 * up + .06 * gone + .035 * shake, y: -.02 * see - .1 * up, left: wide, right: wide, wide: .62 + .38 * gasp + .18 * gone, tall: .45 + .55 * gasp + .08 * shake - .12 * gone, lift: .55 * gasp + .3 * shake, tilt: .05 * shake + .05 * gone });
  } else if (kind === 'smile') {
    // The grin springs out; it watches the words come, blinks, and winks with its whole cheek; and watches them go.
    const grin = spring(t - AT.type - .1), read = during(t, AT.type + .4, AT.type + 1.25, .2, .22) + during(t, AT.back, AT.swap, .14, .1), wink = smooth((t - AT.wink + .05) / .1) * (1 - spring((t - AT.wink - .48) * .9));
    const shut = 1 - .95 * (during(t, AT.type + 1.18, AT.type + 1.34, .06, .08) + during(t, AT.back - .06, AT.back + .1, .06, .08));
    Object.assign(f, { x: -.11 * read + .03 * wink, y: .02 * read + .02 * wink, left: shut * (1 - .25 * wink), right: shut * (1 - wink), pull: -.6 + 1.35 * grin + .12 * wink, wide: .75 + .25 * grin, tall: .7 + .3 * grin + .06 * wink, lift: .3 * (grin - 1) + wink, tilt: -.07 * wink, glint: Math.sin(Math.PI * clamp((t - AT.wink) / .64)) });
  }
  return f;
}
