import { reducedMotion } from '../brand/motion.js';

/**
 * The page's one parallax: every 3D canvas on the page (the hero's wordmark, the stage's book, coin and puzzle, the
 * footer's hat) turns its camera a little toward the pointer, by the same amount, from this one value. Each canvas
 * applies it to its camera (`aim`), never to its objects, so nothing anywhere is left out of it and no part of any
 * scene's own choreography is touched.
 *
 * `parallax.x` and `parallax.y` run -1 → 1 (0 in the middle; y down), eased toward the pointer on one spring here, so
 * every canvas moves identically. Mouse and pen here; on a phone, the finger on the screen
 * and the way it is tilted (lib/hand); leaving the window brings it back to the middle; nothing at all under reduced motion.
 */
export const parallax = { x: 0, y: 0 };

/**
 * How far a camera turns at the window's edge (rad): gentle, but there to be seen. Further on a phone: what it turns
 * is a third the size there, and the same few degrees could hardly be made out.
 */
const byHand = typeof window !== 'undefined' && window.matchMedia('(hover: none) and (pointer: coarse)').matches;
export const PARALLAX = byHand ? { yaw: .19, pitch: .12 } : { yaw: .1, pitch: .065 };

/** The lens the page's 3D is seen through (its height, deg), and how far off it that puts the screen's own plane, for a screen `height` tall. */
export const FOV = 30;
export const lensDistance = height => height / 2 / Math.tan(FOV * Math.PI / 360);

const target = { x: 0, y: 0 };
const listeners = new Set();
const PACE = 4;
let frame = 0, last = 0, pace = PACE;

function step(now) {
  frame = 0;
  const dt = Math.min((now - last) / 1000, .05), ease = 1 - Math.exp(-dt * pace);
  last = now;
  parallax.x += (target.x - parallax.x) * ease;
  parallax.y += (target.y - parallax.y) * ease;
  const settled = Math.abs(target.x - parallax.x) < 1e-4 && Math.abs(target.y - parallax.y) < 1e-4;
  if (settled) { parallax.x = target.x; parallax.y = target.y; }
  listeners.forEach(listener => listener(parallax));
  if (!settled) frame = requestAnimationFrame(step);
}

/** Ease the parallax to (x, y), at `rate` a second. */
export function aimAt(x, y, rate = PACE) {
  pace = rate;
  target.x = x; target.y = y;
  if (!frame) { last = performance.now(); frame = requestAnimationFrame(step); }
}

if (typeof window !== 'undefined' && !reducedMotion) {
  const clamp = value => Math.max(-1, Math.min(1, value));
  window.addEventListener('pointermove', event => {
    if (event.pointerType === 'touch') return;
    aimAt(clamp(event.clientX / window.innerWidth * 2 - 1), clamp(event.clientY / window.innerHeight * 2 - 1));
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => aimAt(0, 0), { passive: true });
  window.addEventListener('blur', () => aimAt(0, 0));
}

/** Call `listener(parallax)` on every step of the eased value (each frame while it moves); returns the way to stop. */
export function onParallax(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Turn `camera` round `pivot` by the parallax, `distance` from it, facing it: from straight in front (+z) a little
 * toward the pointer (the scene's right side comes round toward the reader as the pointer goes right). `amount`
 * (0 → 1) scales it: 0 is straight in front, for what is to stay still on the screen.
 */
export function aim(camera, pivot, distance, amount = 1) {
  const yaw = parallax.x * PARALLAX.yaw * amount, pitch = -parallax.y * PARALLAX.pitch * amount;
  camera.position.set(
    pivot.x + Math.sin(yaw) * Math.cos(pitch) * distance,
    pivot.y + Math.sin(pitch) * distance,
    pivot.z + Math.cos(yaw) * Math.cos(pitch) * distance,
  );
  camera.lookAt(pivot.x, pivot.y, pivot.z);
  // At once, not at the next draw: what is picked with the pointer (a ray from this camera) must be seen from where
  // the picture is drawn from, not from wherever the camera was last drawn.
  camera.updateMatrixWorld();
}

/**
 * The same turn, for a camera with no perspective (the hero's, orthographic, already aimed at `pivot`): turned so, a flat
 * word only narrows by a hair. Here the side of it that comes round toward the reader is drawn larger and the side that
 * goes away smaller, as the page's lens would from `lens` away. With the pointer in the middle nothing at all is changed:
 * it goes by how far the turn brings each place nearer, not by the depth of what is there.
 */
export function deepen(camera, pivot, lens) {
  camera.updateProjectionMatrix();
  const view = camera.matrixWorldInverse, p = camera.projectionMatrix.elements, w = camera.matrixWorld.elements;
  // How much nearer a place on the word's own plane is, for each unit across and up it: the camera's way of facing.
  const nearX = w[8] / lens, nearY = w[9] / lens;
  // 1 less that, as a row over the camera's own coordinates (world = its matrix by them).
  const row = [0, 4, 8].map(k => -(nearX * w[k] + nearY * w[k + 1]));
  row.push(1 - (nearX * (w[12] - pivot.x) + nearY * (w[13] - pivot.y)));
  // (About where the pivot is on the screen, which stays there.)
  const v = view.elements, at = k => v[k] * pivot.x + v[k + 4] * pivot.y + v[k + 8] * pivot.z + v[k + 12];
  const cx = p[0] * at(0) + p[12], cy = p[5] * at(1) + p[13];
  for (let k = 0; k < 4; k++) {
    const more = row[k] - (k === 3 ? 1 : 0);
    p[k * 4] += cx * more; p[k * 4 + 1] += cy * more; p[k * 4 + 3] = row[k];
  }
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
}
