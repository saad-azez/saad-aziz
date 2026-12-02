import * as THREE from 'three';

/**
 * The coin's words coming in (and going out) through a lens (DotStage coinSays), as in the reference recording: the
 * face's canvas, the saying drawn still on it, drawn through one pass into a texture the face and the puzzle show.
 *
 * At `t` 0 nothing. As it runs to 1 a ragged patch opens over the words from their top middle, wider than tall, and
 * what is in it is seen through a strong lens: magnified more the further out from the words' middle (the rows bow into
 * a smile), out of focus there and split blue in, orange out. The patch is cut in the words' own coordinates, so the
 * lens bends its edge too and it cuts the letters into clean slivers. It all eases off slowly; at 1 the words are
 * exactly as drawn. (Tuned frame against frame with the recording, on its own words.)
 */

const VERTEX = /* glsl */`
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const FRAGMENT = /* glsl */`
uniform sampler2D uSrc;
uniform float uT;
uniform vec2 uCentre;   // the lens's middle: the words' middle
uniform vec2 uFrom;     // where the patch opens from: the words' top middle
uniform float uSeed;
uniform vec3 uInk;     // the words' colour (linear)
varying vec2 vUv;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7)) + uSeed) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float cover(vec2 uv) { return texture2D(uSrc, uv).a; }

void main() {
  float e = uT, s = pow(1.0 - e, .6);     // s: how strong the lens still is (eases off slowly)
  vec2 p = vUv - uCentre;
  float r = length(p);
  // Magnified more toward the edge (pincushion: the rows bow into a smile).
  vec2 src = uCentre + p / (1.0 + 1.2 * s * r * r * 4.0);

  // The patch, in the words' own coordinates (so the lens bends its edge too), opening from their top middle, wider
  // than tall; its ragged edge cuts the letters clean. And in the view, never far past the words.
  vec2 m = (src - uFrom) * vec2(.72, 1.0);
  float mr = length(m), ang = atan(m.y, m.x);
  float rag = (vnoise(vec2(ang * 3.0, 2.0)) - .5) * .3 + (vnoise(m * 16.0) - .5) * .18 + (vnoise(m * 50.0) - .5) * .16;
  float R = mix(-.01, .5, pow(e, .95));
  float inside = step(mr + rag * s * .5, R);
  vec2 sm = (vUv - uFrom) * vec2(.72, 1.0);
  inside *= step(length(sm) + rag * s * .3, R * 1.12 + .02);
  if (inside <= 0.0) { gl_FragColor = vec4(0.0); return; }

  // Out of focus toward the edge (and a little everywhere while it is strong), split blue in and orange out.
  float blur = .05 * s * (r * r * 4.0 + .12) * .5, split = .016 * s * r * 2.0;
  float g = 0.0, red = 0.0, blue = 0.0;
  for (int i = 0; i < 16; i++) {
    float k = float(i);
    vec2 q = src + vec2(cos(k * 2.39996), sin(k * 2.39996)) * sqrt((k + .5) / 16.0) * blur;
    g += cover(q);
    red += cover(uCentre + (q - uCentre) * (1.0 - split));
    blue += cover(uCentre + (q - uCentre) * (1.0 + split));
  }
  vec3 cov = vec3(red, g, blue) / 16.0;
  float alpha = max(cov.g, max(cov.r, cov.b));
  // The words' own colour, each channel by its own coverage (where red is covered more than blue the edge goes warm).
  gl_FragColor = vec4(uInk * cov / max(alpha, 1e-4), alpha);
}
`;

export default class CoinLens {
  constructor(size) {
    // (Linear, as the face reads its canvas texture once decoded: the face sees no difference between the two.)
    this.target = new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType, depthBuffer: false });
    this.target.texture.anisotropy = 4;
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERTEX, fragmentShader: FRAGMENT,
      uniforms: {
        uSrc: { value: null }, uT: { value: 0 }, uInk: { value: new THREE.Color() },
        // (Texture space, y up: the face's two lines sit about its middle, their top a little above.)
        uCentre: { value: new THREE.Vector2(.5, .5) }, uFrom: { value: new THREE.Vector2(.5, .58) }, uSeed: { value: 0 },
      },
      depthTest: false, depthWrite: false, blending: THREE.NoBlending,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    this.quad.frustumCulled = false;
    this.scene = new THREE.Scene();
    this.scene.add(this.quad);
    this.camera = new THREE.Camera();
  }

  get texture() { return this.target.texture; }

  /** Draw `source` (the face's canvas texture, its words in `ink`) through the lens at `t`; `seed` picks its ragged edge. */
  draw(renderer, source, t, seed = 0, ink = '#ffffff') {
    const u = this.material.uniforms;
    u.uInk.value.set(ink);
    u.uSrc.value = source;
    u.uT.value = t;
    u.uSeed.value = seed;
    const was = renderer.getRenderTarget(), scissor = renderer.getScissorTest();
    renderer.setScissorTest(false);
    renderer.setRenderTarget(this.target);
    renderer.render(this.scene, this.camera);
    renderer.setRenderTarget(was);
    renderer.setScissorTest(scissor);
  }

  dispose() {
    this.target.dispose();
    this.material.dispose();
    this.quad.geometry.dispose();
  }
}
