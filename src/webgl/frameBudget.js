/**
 * The canvases' resolution, matched to what this device can draw.
 *
 * lib/device.js picks a resolution by the kind of device (a phone, or not). A
 * computer with a weak graphics chip is not a phone, but cannot draw the stage
 * at full resolution either: the page stutters. So, once the opening has
 * settled, the frames are timed: whenever two seconds in a row run below about
 * 40 frames a second, the canvases are drawn a step less finely
 * (device.drawLessFinely), until they keep up or reach the lowest step. A
 * device that keeps up is never touched.
 *
 * It only ever goes down: a quiet stretch would otherwise raise it again, and
 * the next busy one lower it, back and forth for as long as the page is open.
 */

import { drawLessFinely } from '../lib/device.js';

const SLOW = 25;        // ms: a frame slower than this is below 40 a second
const WINDOW = 60;      // frames to a measurement at most…
const SPAN = 1000;      // …or this many ms, whichever comes first: a device at 8 frames a second is not left for 8 s
const STRIKES = 2;      // slow measurements in a row before stepping down
const REST = 1500;      // ms after a step before measuring again: the resize itself costs a frame or two

export function watchFrameBudget() {
  const times = [];
  let last = 0, strikes = 0, restUntil = 0, since = 0;
  const tick = now => {
    // A hidden tab, or a frame after one (the gap is the time away, not a slow frame), is not measured.
    if (document.hidden) { last = 0; requestAnimationFrame(tick); return; }
    if (last && now >= restUntil) { if (!times.length) since = now; times.push(now - last); }
    last = now;
    if (times.length === WINDOW || (times.length >= 4 && now - since >= SPAN)) {
      const median = times.sort((a, b) => a - b)[times.length >> 1];
      times.length = 0;
      strikes = median > SLOW ? strikes + 1 : 0;
      if (strikes === STRIKES) {
        strikes = 0;
        restUntil = now + REST;
        if (!drawLessFinely()) return; // at the lowest: nothing more to do, stop timing
      }
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
