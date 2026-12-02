/**
 * Bring a canvas back after the browser takes its WebGL context away.
 *
 * Over a long visit the browser can drop a page's WebGL contexts: the GPU process restarts, the machine sleeps
 * and wakes, the tab sits in the background under memory pressure, or another tab needs the GPU. The canvas
 * then shows nothing. three.js asks for the context back (it cancels the 'webglcontextlost' event) and rebuilds
 * its own state when 'webglcontextrestored' fires. Two things are not rebuilt for us: these scenes draw only
 * when something changes, so nothing draws the restored canvas, and render targets baked once (the hero's
 * backdrop, the footer's edge mask) come back empty. `onRestored` re-bakes and redraws.
 */
export function recoverContext(renderer, onRestored) {
  const canvas = renderer.domElement;
  const restored = () => requestAnimationFrame(() => onRestored());
  canvas.addEventListener('webglcontextrestored', restored);
  return () => canvas.removeEventListener('webglcontextrestored', restored);
}
