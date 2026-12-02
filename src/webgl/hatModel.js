import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import hatUrl from '../assets/3D/straw_hat.glb?url';

/**
 * straw_hat.glb, fetched and decoded once for the whole page. The hero
 * (webgl/hero/Props) and the footer (webgl/footer/FooterHat) each wrap the same
 * geometry and painted texture in a mesh of their own.
 */
let pending = null;

export function loadHat() {
  pending ??= new Promise((resolve, reject) => {
    new GLTFLoader().load(hatUrl, gltf => {
      const mesh = gltf.scene.getObjectByProperty('isMesh', true);
      resolve({ gltf, mesh, geometry: mesh?.geometry ?? null, map: mesh?.material?.map ?? null });
    }, undefined, reject);
  });
  return pending;
}
