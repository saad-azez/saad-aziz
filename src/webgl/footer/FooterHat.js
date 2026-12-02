import * as THREE from 'three';
import { loadHat } from '../hatModel.js';
import { HAT } from '../hero/Props.js';
import { pixelRatio } from '../../lib/device.js';
import { recoverContext } from '../contextRecovery.js';
import { onParallax, aim } from '../../lib/parallax.js';


/**
 * The footer's top: a band of the straw hat's own straw — dune ripples and
 * grain in the brim's colours — across the head of the footer, its lower edge
 * a slow, rolling line (as clouds edge a sky). In the middle it flows down into
 * the hat: straw_hat.glb, the one the hero's S wears, at its own size, in its
 * own colours, printed still as a dune. The band's edge comes down to meet the
 * hat's brim in soft shoulders, so the band and the hat read as one thing.
 *
 * One mesh round the page's one decoded hat (webgl/hatModel). It draws only
 * while it moves, or when its size changes.
 */

const NOISE = /* glsl */`
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
  }
`;

const VERTEX = /* glsl */`
  varying vec2 vUv;
  varying vec3 vLocal;
  varying vec3 vNormal;
  void main() {
    vUv = uv;
    vLocal = position;
    vNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
  }
`;

const FRAGMENT = /* glsl */`
  uniform sampler2D uMap;
  uniform float uTexel;
  uniform vec3 uCrown, uCrownShade, uBrim, uBrimShade, uBand, uBandShade, uInk;
  uniform vec3 uLight;
  varying vec2 vUv;
  varying vec3 vLocal;
  varying vec3 vNormal;
  ${NOISE}

  void main() {
    // Where the band is, from the painted texture (as the hero's hat finds it).
    vec3 t = texture2D(uMap, vUv).rgb * 0.4;
    t += texture2D(uMap, vUv + vec2(uTexel, 0.0)).rgb * 0.15;
    t += texture2D(uMap, vUv - vec2(uTexel, 0.0)).rgb * 0.15;
    t += texture2D(uMap, vUv + vec2(0.0, uTexel)).rgb * 0.15;
    t += texture2D(uMap, vUv - vec2(0.0, uTexel)).rgb * 0.15;
    float band = step(0.62, (t.r - t.g) / (t.r + 0.001));

    // The brim: everything wider than the crown's walls.
    float brim = step(0.275, length(vLocal.xz));
    vec3 n = normalize(vNormal);
    if (!gl_FrontFacing) n = -n;
    float light = clamp(dot(n, normalize(uLight)), 0.0, 1.0);

    // Dune ripples: long, wavy ridges bent by slow noise and broken here and there, so they read as
    // sand. Each ripple's windward face catches the light; its lee falls into shade.
    vec2 p = vLocal.xz;
    float bend = noise(p * 5.0) * 2.4 + noise(p * 13.0 + 4.0) * 0.9 + noise(p * 31.0) * 0.25;
    float along = p.x * 0.35 + p.y + vLocal.y * 0.6;
    float wave = fract(along * 85.0 + bend * 3.0);
    float lee = smoothstep(0.45, 0.6, wave) * (1.0 - smoothstep(0.9, 1.0, wave));
    float breakup = smoothstep(0.25, 0.55, noise(p * 22.0 + 9.0));

    // A hard split between the lit and shaded sides, as a two-colour print has.
    float tone = smoothstep(0.25, 0.6, light) * 0.85 + 0.15;
    tone -= lee * mix(0.5, 0.75, light) * mix(0.4, 1.0, breakup) * (1.0 - band);
    // The hollow of the crown, and the brim's underside, sit in their own shadow.
    if (!gl_FrontFacing) tone *= 0.3;

    // Grain: the tone becomes a scatter of lit and shaded specks, as ink on paper.
    float grain = hash(floor(gl_FragCoord.xy));
    float lit = step(grain * 0.7 + 0.15, tone);
    float deep = step(tone, grain * 0.35);

    vec3 shade = mix(mix(uCrownShade, uBrimShade, brim), uBandShade, band);
    vec3 face = mix(mix(uCrown, uBrim, brim), uBand, band);
    vec3 color = mix(shade, face, lit);
    color = mix(color, mix(uInk, shade, 0.45), deep);
    color = mix(color, mix(uInk, shade, 0.6), lee * breakup * (1.0 - band) * (1.0 - lit) * 0.7);
    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }
`;

/**
 * The band: the brim's straw drawn flat across the top of the sheet, down to uEdge (per column, a
 * height up the sheet). Same ripples, same grain, same colours as the brim; past the edge, nothing,
 * so the page shows through.
 */
const BAND_VERTEX = /* glsl */`
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const BAND_FRAGMENT = /* glsl */`
  uniform sampler2D uEdge;
  uniform vec3 uBrim, uBrimShade, uInk;
  uniform float uScale;
  uniform vec2 uDrift;
  varying vec2 vUv;
  ${NOISE}

  void main() {
    float edge = texture2D(uEdge, vec2(vUv.x, 0.5)).r;
    if (vUv.y < edge) discard;
    // In CSS pixels, so the ripples keep the brim's size on any screen.
    vec2 p = gl_FragCoord.xy / uScale + uDrift;
    vec2 q = p / 140.0;
    float bend = noise(q) * 2.4 + noise(q * 2.6 + 4.0) * 0.9 + noise(q * 6.2) * 0.25;
    float wave = fract((p.y + p.x * 0.35) / 7.0 + bend * 3.0);
    float lee = smoothstep(0.45, 0.6, wave) * (1.0 - smoothstep(0.9, 1.0, wave));
    float breakup = smoothstep(0.25, 0.55, noise(q * 4.4 + 9.0));
    // Lit as the brim's upper face is, with a slow swell of light across it, and a little shade
    // gathering along the edge, as under the lip of a brim.
    float tone = 0.8 + (noise(q * 0.35) - 0.5) * 0.25;
    tone -= smoothstep(0.06, 0.0, vUv.y - edge) * 0.45;
    tone -= lee * 0.6 * mix(0.4, 1.0, breakup);
    float grain = hash(floor(gl_FragCoord.xy));
    float lit = step(grain * 0.7 + 0.15, tone);
    vec3 color = mix(uBrimShade, uBrim, lit);
    color = mix(color, mix(uInk, uBrimShade, 0.6), lee * breakup * (1.0 - lit) * 0.7);
    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }
`;

const colour = hex => ({ value: new THREE.Color(hex) });

export default class FooterHat {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(pixelRatio(), 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.autoClear = false;
    // A context the browser took away and gave back: measure the edge again (its mask is a render target) and draw.
    this.stopRecovery = recoverContext(this.renderer, () => this.resize());
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(26, 1, .1, 50);
    this.camera.position.set(0, 0, 6);
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERTEX, fragmentShader: FRAGMENT, side: THREE.DoubleSide,
      uniforms: {
        uMap: { value: null }, uTexel: { value: 1 / 512 },
        uCrown: colour(HAT.crown), uCrownShade: colour(HAT.crownShade),
        uBrim: colour(HAT.brim), uBrimShade: colour(HAT.brimShade),
        uBand: colour(HAT.band), uBandShade: colour(HAT.bandShade),
        uInk: colour(HAT.ink), uLight: { value: new THREE.Vector3(-.5, .9, .45) },
      },
    });
    this.maskMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
    this.edge = null;
    this.band = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      vertexShader: BAND_VERTEX, fragmentShader: BAND_FRAGMENT, depthTest: false, depthWrite: false,
      uniforms: { uEdge: { value: null }, uBrim: colour(HAT.brim), uBrimShade: colour(HAT.brimShade), uInk: colour(HAT.ink), uScale: { value: 1 }, uDrift: { value: new THREE.Vector2() } },
    }));
    this.band.frustumCulled = false;
    this.bandScene = new THREE.Scene();
    this.bandScene.add(this.band);

    // Drawn once a frame is due and the footer is on screen; and on each step of the page's parallax, which turns
    // the camera a little round the hat toward the pointer (pose).
    this.tick = this.tick.bind(this);
    this.stopParallax = onParallax(() => this.wake());

    loadHat().then(({ geometry, map }) => {
      if (this.disposed || !geometry) return;
      this.material.uniforms.uMap.value = map;
      this.material.uniforms.uTexel.value = 1 / (map?.image?.width || 512);
      this.mesh = new THREE.Mesh(geometry, this.material);
      // The model is a unit hat standing on y = 0: centre it on its crown.
      this.mesh.position.y = -.24;
      this.hat = new THREE.Group();
      this.hat.add(this.mesh);
      this.hat.scale.setScalar(3.4);
      // Tipped toward the reader, so the brim spreads wide and the hollow of the crown shows.
      this.hat.rotation.set(.55, 1.9, -.12);
      this.rest = this.hat.rotation.clone();
      this.scene.add(this.hat);
      this.resize();
    }, () => {});
  }

  resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h || !this.hat || this.disposed) return;
    this.renderer.setSize(w, h, false);
    // The hat at its own size: as many pixels to the unit as in a strip clamp(240px, 34vw, 520px)
    // tall, whatever the sheet's height. Centred both ways.
    const strip = THREE.MathUtils.clamp(window.innerWidth * .34, 240, 520);
    this.camera.aspect = w / h;
    this.camera.zoom = (strip / h) * Math.min(1, w / strip / 1.9);
    this.camera.updateProjectionMatrix();
    this.band.material.uniforms.uScale.value = this.renderer.getPixelRatio();
    // The band's edge is measured against the hat at rest, so it does not shift as the hat leans.
    this.hat.rotation.copy(this.rest);
    this.measureEdge(w, h);
    this.pose();
    this.draw();
  }

  /**
   * The band's lower edge, per column, as a height up the sheet (0 at the foot, 1 at the head): a
   * rolling line across the top, coming down in soft shoulders to the hat's brim in the middle.
   */
  measureEdge(w, h) {
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    const width = Math.max(1, Math.round(size.x / 2)), height = Math.max(1, Math.round(size.y / 2));
    const target = new THREE.WebGLRenderTarget(width, height);
    this.mesh.material = this.maskMaterial;
    this.renderer.setRenderTarget(target);
    this.renderer.setClearColor(0x000000, 1);
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);
    const pixels = new Uint8Array(width * height * 4);
    this.renderer.readRenderTargetPixels(target, 0, 0, width, height, pixels);
    this.renderer.setRenderTarget(null);
    this.mesh.material = this.material;
    target.dispose();

    // Where the hat's brim sits in each column: the lowest point of its silhouette (rows stored foot first).
    const hat = new Float32Array(width).fill(2);
    for (let x = 0; x < width; x++) {
      for (let y = 0; y < height; y++) {
        if (pixels[(y * width + x) * 4] > 127) { hat[x] = y / height; break; }
      }
    }

    // The band's edge: round tops bulging up into it from below, as the clouds do into the sky, in
    // three rows of different sizes laid over each other (the band ends at the highest top in each
    // column), in CSS pixels so they keep their shape on any screen.
    const bump = (px, size, shift) => {
      const f = (((px + shift) / size) % 1 + 1) % 1 * 2 - 1;
      return Math.sqrt(Math.max(0, 1 - f * f));
    };
    const edge = new Float32Array(width);
    for (let x = 0; x < width; x++) {
      const px = x / width * w;
      const top = Math.max(bump(px, 230, 40) * 46, bump(px, 150, 120) * 34 - 4, bump(px, 96, 10) * 22 - 10);
      edge[x] = 1 - (h * .62 - top) / h;
    }

    // The shoulders: each column comes down to the hat's brim where the hat is, and eases back up
    // to the rolling line over a smooth falloff either side, so the band pours into the brim.
    const reach = Math.max(1, Math.round(width * .1));
    for (let x = 0; x < width; x++) {
      let low = edge[x];
      for (let k = Math.max(0, x - reach); k <= Math.min(width - 1, x + reach); k++) {
        if (hat[k] > 1) continue;
        const d = Math.abs(k - x) / reach;
        const ease = d * d * (3 - 2 * d);
        // Meet the brim a little inside its edge, so no seam can open between band and hat.
        const target = hat[k] + .04;
        low = Math.min(low, target + (edge[x] - target) * ease);
      }
      edge[x] = low;
    }

    this.edge?.dispose();
    this.edge = new THREE.DataTexture(edge, width, 1, THREE.RedFormat, THREE.FloatType);
    this.edge.magFilter = this.edge.minFilter = THREE.LinearFilter;
    this.edge.needsUpdate = true;
    this.band.material.uniforms.uEdge.value = this.edge;
  }

  /** Whether the footer is on screen: off it, nothing is drawn. */
  setVisible(visible) {
    this.visible = visible;
    if (visible) this.wake();
  }

  wake() {
    if (this.frame || !this.visible || !this.hat || this.disposed) return;
    this.last = performance.now();
    this.frame = requestAnimationFrame(this.tick);
  }

  tick(now) {
    this.frame = 0;
    if (!this.visible || this.disposed) return;
    this.last = now;
    this.pose();
    this.draw();
  }

  /** The hat at rest, the band's straw in place, and the camera turned a little toward the pointer (lib/parallax). */
  pose() {
    if (!this.hat) return;
    this.hat.rotation.copy(this.rest);
    aim(this.camera, this._origin ??= new THREE.Vector3(), 6);
    this.band.material.uniforms.uDrift.value.set(0, 0);
  }

  draw() {
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.clear();
    this.renderer.render(this.bandScene, this.camera);
    this.renderer.clearDepth();
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frame);
    this.stopRecovery();
    this.stopParallax();
    // The geometry and texture are the page's one hat: the hero still wears them.
    this.material.dispose();
    this.maskMaterial.dispose();
    this.band.geometry.dispose();
    this.band.material.dispose();
    this.edge?.dispose();
    this.renderer.dispose();
  }
}
