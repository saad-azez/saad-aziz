/**
 * A phone or a tablet: a touch screen, or a small one. The page runs two
 * WebGL scenes and the book's pictures, and a mobile browser that runs out of
 * memory throws the tab away and loads it again from the top (the loader, the
 * hero). So there everything is drawn a little less finely: the canvases at a
 * lower pixel ratio (`PIXEL_RATIO`), and the book's covers and pictures
 * smaller (Book.js, journal/coverArt.js). Nothing anyone would see at that
 * size.
 */
export const LITE = typeof window !== 'undefined'
  && (window.matchMedia('(pointer: coarse)').matches || Math.min(window.screen.width, window.screen.height) < 700);

/** The most device pixels a canvas is drawn at per CSS pixel. */
export const PIXEL_RATIO = LITE ? 1.5 : 1.75;

/**
 * How much of that the canvases are drawn at now: 1, unless this device has shown it cannot keep up
 * (webgl/frameBudget.js), and then less, down to `LOWEST`. Never raised again in the same visit.
 */
let scale = 1;
const LOWEST = .5;

/** How finely the canvases are drawn on this screen. */
export const pixelRatio = () => Math.min(window.devicePixelRatio || 1, PIXEL_RATIO) * scale;

/** Draw the canvases a step less finely; the renderers hear 'quality' and resize. False once at the lowest. */
export function drawLessFinely() {
  if (scale <= LOWEST) return false;
  scale = Math.max(LOWEST, scale * .8);
  window.dispatchEvent(new Event('quality'));
  return true;
}

let software;
/**
 * WebGL with no graphics chip behind it: the browser draws it on the CPU (SwiftShader, llvmpipe, Windows' Basic
 * Render Driver), as on a computer whose chip it does not trust, a virtual machine or a remote desktop. Every
 * triangle costs there what a pixel costs elsewhere, so the stage's finest meshes are built coarser (Book.js,
 * journal/Stickers.js). Asked once, of a throwaway context; false where the browser will not say.
 */
export function softwareGL() {
  if (software !== undefined) return software;
  software = false;
  try {
    const gl = document.createElement('canvas').getContext('webgl');
    const info = gl?.getExtension('WEBGL_debug_renderer_info');
    software = /swiftshader|llvmpipe|softpipe|software|basic render/i.test(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch { /* no WebGL at all: the site says so elsewhere */ }
  return software;
}
