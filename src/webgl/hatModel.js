import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import hatUrl from '../assets/3D/straw_hat.glb?url';

/**
 * straw_hat.glb, fetched and decoded once for the whole page, and on the GPU once at most. The hero
 * (webgl/hero/Props) and the footer (webgl/footer/FooterHat) each have a canvas, so each would hold a copy of its own:
 * they take turns instead. Whoever asked last wears it (`wearHat`); when it lets go (`dropHat`) its buffers and its
 * picture are freed, and it goes back to anyone still asking.
 */
let pending = null;
let model = null;
/** Who is asking for it, the one wearing it last: `{ who, on, off }`. */
const asking = [];

export function loadHat() {
  pending ??= new Promise((resolve, reject) => {
    new GLTFLoader().load(hatUrl, gltf => {
      const mesh = gltf.scene.getObjectByProperty('isMesh', true);
      model = { gltf, mesh, geometry: mesh?.geometry ?? null, map: mesh?.material?.map ?? null };
      resolve(model);
    }, undefined, reject);
  });
  return pending;
}

/** Off the GPU, in every canvas that has drawn it. (Kept decoded: drawn again, it is sent again.) */
export function freeHat() {
  model?.geometry?.dispose();
  model?.map?.dispose();
}

/** Ask for the hat: `on()` puts it in the scene, `off()` takes it out again. */
export function wearHat(who, on, off) {
  const wearing = asking.at(-1);
  if (wearing?.who === who) return;
  if (wearing) { wearing.off(); freeHat(); }
  const at = asking.findIndex(one => one.who === who);
  if (at >= 0) asking.splice(at, 1);
  asking.push({ who, on, off });
  on();
}

export function dropHat(who) {
  const at = asking.findIndex(one => one.who === who);
  if (at < 0) return;
  const [one] = asking.splice(at, 1);
  if (at < asking.length) return;   // (it had been taken from it already)
  one.off();
  freeHat();
  asking.at(-1)?.on();
}
