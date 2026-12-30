/**
 * The canvases' resolution, matched to what this device can draw.
 *
 * lib/device.js picks a resolution by the kind of device (a phone, or not). A
 * weak graphics chip may not keep up with it: the page stutters. So, once the
 * opening has settled, the frames are timed: whenever two seconds in a row run
 * below about 40 frames a second, the canvases are drawn a step less finely
 * (device.setFineness), until they keep up or reach the lowest step.
 *
 * But slow frames are not always the drawing's fault. An iPhone in Low Power
 * Mode (and other phones saving their battery) runs every page at 30 frames a
 * second, however little it draws: stepped down for that, the 3D is blurred and
 * not a frame is gained. So a step down is kept only if it was worth it: when the
 * lowest has made the frames no quicker than they were at the start, everything is
 * drawn finely again, and it is left at that.
 */

import { FINENESS, setFineness } from '../lib/device.js';

const SLOW = 25;        // ms: a frame slower than this is below 40 a second
const WORTH = .85;      // stepping down is worth it if frames then take at most this much of the time they did
const WINDOW = 60;      // frames to a measurement at most…
const SPAN = 1000;      // …or this many ms, whichever comes first: a device at 8 frames a second is not left for 8 s
const STRIKES = 2;      // slow measurements in a row before stepping down
const REST = 700;       // ms after a step before measuring again: the resize itself costs a frame or two

export function watchFrameBudget() {
  const times = [];
  let last = 0, strikes = 0, restUntil = 0, since = 0, step = 0;
  /** How long a frame took before the first step down (ms). */
  let before = 0;
  const go = (to, now) => { step = to; strikes = 0; restUntil = now + REST; setFineness(FINENESS[to]); };
  const tick = now => {
    // A hidden tab, or a frame after one (the gap is the time away, not a slow frame), is not measured.
    if (document.hidden) { last = 0; times.length = 0; requestAnimationFrame(tick); return; }
    if (last && now >= restUntil) { if (!times.length) since = now; times.push(now - last); }
    last = now;
    if (times.length === WINDOW || (times.length >= 4 && now - since >= SPAN)) {
      const median = times.sort((a, b) => a - b)[times.length >> 1];
      times.length = 0;
      strikes = median > SLOW ? strikes + 1 : 0;
      if (strikes === STRIKES) {
        if (!step) before = median;
        if (step < FINENESS.length - 1) go(step + 1, now);
        else {
          // At the lowest, and still slow: keep it only if it is quicker for it. Either way there is nothing more to try.
          if (median > before * WORTH) go(0, now);
          return;
        }
      }
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
