import { reducedMotion } from '../brand/motion.js';

/**
 * The page's one parallax: every 3D canvas on the page (the hero's wordmark, the stage's book, coin and puzzle, the
 * footer's hat) turns its camera a little toward the pointer, by the same amount, from this one value. Each canvas
 * applies it to its camera (`aim`), never to its objects, so nothing anywhere is left out of it and no part of any
 * scene's own choreography is touched.
 *
 * `parallax.x` and `parallax.y` run -1 → 1 (0 in the middle; y down), eased toward the pointer on one spring here, so
 * every canvas moves identically. Mouse and pen only (a finger dragging the page is not aiming anything); leaving the
 * window brings it back to the middle; nothing at all under reduced motion.
 */
export const parallax = { x: 0, y: 0 };

/** How far a camera turns at the window's edge (rad): gentle, but there to be seen. */
export const PARALLAX = { yaw: .1, pitch: .065 };

const target = { x: 0, y: 0 };
const listeners = new Set();
let frame = 0, last = 0;

function step(now) {
  frame = 0;
  const dt = Math.min((now - last) / 1000, .05), ease = 1 - Math.exp(-dt * 4);
  last = now;
  parallax.x += (target.x - parallax.x) * ease;
  parallax.y += (target.y - parallax.y) * ease;
  const settled = Math.abs(target.x - parallax.x) < 1e-4 && Math.abs(target.y - parallax.y) < 1e-4;
  if (settled) { parallax.x = target.x; parallax.y = target.y; }
  listeners.forEach(listener => listener(parallax));
  if (!settled) frame = requestAnimationFrame(step);
}

function aimAt(x, y) {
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
