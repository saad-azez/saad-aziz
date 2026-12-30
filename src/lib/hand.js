import { reducedMotion } from '../brand/motion.js';
import { aimAt } from './parallax.js';

/**
 * On a phone or a tablet there is no pointer to hover with: the hand drives the page's one parallax (lib/parallax)
 * instead, so everything in 3D answers it, by the same amount and on the same spring. Nothing is asked of anyone.
 *
 * The finger: while it is on the screen, sliding the page or not, the 3D turns toward it, as it does toward a pointer;
 * lifted, it swings back slowly.
 *
 * The tilt, added to it, wherever the browser simply tells a page how it is held (most Android ones). Safari would
 * have to ask its owner first, and is not made to: an iPhone has the finger alone. The screen is a window on the scene:
 * tip its right edge away and the scene is seen from the left. However the phone is held is the middle; tilt it RANGE
 * from there and the turn is full; further, and the middle is pulled along, so it answers at once on the way back.
 */

/** How fast it follows the finger, and swings back once it is lifted (per second; parallax's own is 4). */
const FOLLOW = 5, BACK = 1.8;
/** How far from the middle the tilt's turn is full (rad), across and up. */
const RANGE = { x: .26, y: .24 };
/** A hand is never still: less than this (of the whole turn) is not a tilt, and nothing is drawn again for it. */
const STILL = .035;
/** The tilt waits while the page scrolls and this long after (ms). */
const AFTER_SCROLL = 160;

const clamp = value => Math.max(-1, Math.min(1, value));
const finger = { x: 0, y: 0 }, tilt = { x: 0, y: 0 };
const turn = rate => aimAt(clamp(finger.x + tilt.x), clamp(finger.y + tilt.y), rate);

function onTouch(event) {
  const touch = event.touches[0];
  if (!touch) return;
  finger.x = clamp(touch.clientX / window.innerWidth * 2 - 1);
  finger.y = clamp(touch.clientY / window.innerHeight * 2 - 1);
  turn(FOLLOW);
}
function onLift(event) {
  if (event.touches.length) return;
  finger.x = finger.y = 0;
  turn(BACK);
}

/** Which way the phone faces, from its angles, as the reader sees the screen (rad): `x` its right edge away, `y` its top edge up. */
export function facing(beta, gamma, turned) {
  const b = beta * Math.PI / 180, g = gamma * Math.PI / 180;
  // By which way down is, not by the angles themselves: they jump as a phone comes upright.
  const gx = Math.cos(b) * Math.sin(g), gy = -Math.sin(b), gz = Math.cos(b) * Math.cos(g);
  const t = turned * Math.PI / 180;
  const sx = gx * Math.cos(t) - gy * Math.sin(t), sy = gx * Math.sin(t) + gy * Math.cos(t);
  // (The more upright, the less of a tip to the side gravity shows: made up for, down to where it shows next to nothing.)
  return { x: Math.asin(clamp(sx / Math.max(.45, Math.hypot(sx, gz)))), y: Math.atan2(-sy, gz) };
}

const near = angle => Math.atan2(Math.sin(angle), Math.cos(angle));   // the short way round
let middle = null, scrolledAt = -Infinity;
const recentre = () => { middle = null; };

/** One reading: the turn it asks for ({ x, y }, -1 → 1). */
function read(at) {
  middle ??= { ...at };
  const lean = (axis, range) => {
    const d = near(at[axis] - middle[axis]), over = Math.abs(d) - range;
    if (over > 0) middle[axis] = near(middle[axis] + Math.sign(d) * over);
    return clamp(d / range);
  };
  return { x: -lean('x', RANGE.x), y: -lean('y', RANGE.y) };
}

function onTilt(event) {
  if (event.beta == null || event.gamma == null) return;
  const to = read(facing(event.beta, event.gamma, window.screen.orientation?.angle ?? 0));
  if (performance.now() - scrolledAt < AFTER_SCROLL || Math.hypot(to.x - tilt.x, to.y - tilt.y) < STILL) return;
  Object.assign(tilt, to);
  turn();
}

/** Listen to the hand, where that is what the page is used with. */
export function followHand() {
  if (reducedMotion || !window.matchMedia('(hover: none) and (pointer: coarse)').matches) return;
  const heard = { passive: true, capture: true };
  window.addEventListener('touchstart', onTouch, heard);
  window.addEventListener('touchmove', onTouch, heard);
  window.addEventListener('touchend', onLift, heard);
  window.addEventListener('touchcancel', onLift, heard);
  window.addEventListener('deviceorientation', onTilt);
  window.addEventListener('scroll', () => { scrolledAt = performance.now(); }, { passive: true });
  // Turned on its side, or picked up again: held some other way, and that is the middle now.
  window.addEventListener('orientationchange', recentre);
  document.addEventListener('visibilitychange', recentre);
}
