/**
 * A phone or a tablet: a touch screen, or a small one. The page runs two
 * WebGL scenes and the book's pictures, and a mobile browser that runs out of
 * memory throws the tab away and loads it again from the top (the loader, the
 * hero). So there everything is drawn a little less finely: the canvases at a
 * lower pixel ratio than its screen's (`PIXEL_RATIO`), and the book's covers and
 * pictures smaller, its meshes coarser (Book.js, journal/coverArt.js,
 * journal/Stickers.js). Nothing anyone would see at that size.
 */
export const LITE = typeof window !== 'undefined'
  && (window.matchMedia('(pointer: coarse)').matches || Math.min(window.screen.width, window.screen.height) < 700);

/**
 * The most device pixels a canvas is drawn at per CSS pixel. A phone's screen has three, held close to the eye: at 1.5
 * the 3D was soft beside the page's own type. At 2 its edges are as clean as the letters'.
 */
export const PIXEL_RATIO = LITE ? 2 : 1.75;

/**
 * How much of that the canvases can be drawn at, finest first, for a device that cannot keep up (webgl/frameBudget.js).
 * On a phone one step, and never below 1.3 pixels: any less is a blur, on a screen that sharp.
 */
export const FINENESS = LITE ? [1, .65] : [1, .8, .64, .5];
let scale = 1;

/** How finely the canvases are drawn on this screen. */
export const pixelRatio = () => Math.min(window.devicePixelRatio || 1, PIXEL_RATIO) * scale;

/** Draw the canvases at `next` of their finest (one of FINENESS); the renderers hear 'quality' and resize. */
export function setFineness(next) {
  if (next === scale) return;
  scale = next;
  window.dispatchEvent(new Event('quality'));
}

/**
 * The options for a 2D canvas whose picture goes to the GPU as a texture. On a phone it is drawn by the CPU: drawn by the
 * GPU, Safari has to fetch it back to hand it over, and waits for everything else being drawn to finish first (1024 px
 * square on an iPhone 12: 21ms, against 4).
 */
export const TEXTURE_CANVAS = LITE ? { willReadFrequently: true } : undefined;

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
