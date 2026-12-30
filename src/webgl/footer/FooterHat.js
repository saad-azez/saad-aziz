import * as THREE from 'three';
import { loadHat, wearHat, dropHat } from '../hatModel.js';
import { HAT } from '../hero/Props.js';
import { pixelRatio } from '../../lib/device.js';
import { recoverContext } from '../contextRecovery.js';
import { onParallax, aim, parallax } from '../../lib/parallax.js';
import { reducedMotion } from '../../brand/motion.js';
import { afterLoader } from '../gpuWork.js';

/**
 * The footer's top: a band of the straw hat's own straw — dune ripples and
 * grain in the brim's colours — across the head of the footer, its lower edge
 * a slow, rolling line (as clouds edge a sky). In the middle it flows down into
 * the hat: straw_hat.glb, the one the hero's S wears, at its own size, in its
 * own colours, printed still as a dune. The band's edge comes down to meet the
 * hat's brim in soft shoulders, so the band and the hat read as one thing.
 *
 * The straw answers the pointer, the hat's as the band's: its ripples swell and part where the pointer goes and close
 * again behind it (TRAIL), and drift a little with the page's parallax. The band's edge keeps still.
 *
 * The hat is the page's one (webgl/hatModel), had only while the foot of the page is near (`setNear`): away from it, it
 * is not in the scene nor on the GPU. It draws only while it moves, or when its size changes.
 */

/** How many places the pointer has just been are felt in the straw at once. */
const TRAIL = 10;

const NOISE = /* glsl */`
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
  }
`;

/** What the pointer has just gone over, for the band and the hat alike: the straw raised there (`swell`), its ripples parting round it (`push`, CSS px). */
const FELT = /* glsl */`
  uniform vec3 uTrail[${TRAIL}];
  uniform vec2 uDrift;
  uniform float uScale;
  void felt(vec2 at, out float swell, out vec2 push) {
    swell = 0.0;
    push = vec2(0.0);
    for (int i = 0; i < ${TRAIL}; i++) {
      vec2 d = at - uTrail[i].xy;
      float g = uTrail[i].z * exp(-dot(d, d) / 7600.0);
      swell += g;
      push += d * g;
    }
    swell = min(swell, 1.6);
  }
  /** Lit from the upper left: one flank of the swell bright, the other in its shade. */
  float flank(vec2 push) { return clamp(dot(push, vec2(-.5, .85)) / 60.0, -.55, .3); }
`;

const VERTEX = /* glsl */`
  varying vec2 vUv;
  varying vec3 vLocal;
  varying vec3 vNormal;
  varying float vInside;
  void main() {
    vUv = uv;
    vLocal = position;
    // (Facing in toward the hat's own middle: the inside of the crown.)
    vInside = step(dot(normal.xz, position.xz) + normal.y * .05, 0.0);
    vNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
  }
`;

const FRAGMENT = /* glsl */`
  uniform sampler2D uMap;
  uniform float uTexel;
  uniform vec3 uCrown, uCrownShade, uBrim, uBrimShade, uBand, uBandShade, uInk;
  uniform vec3 uLight;
  uniform float uTip;
  varying vec2 vUv;
  varying vec3 vLocal;
  varying vec3 vNormal;
  varying float vInside;
  /** A step across the sheet (CSS px), as one in the hat's own space. */
  uniform mat3 uToHat;
  ${NOISE}
  ${FELT}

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
    // (The ribbon is round the outside of the crown only: what of its red the texture carries on to the inside of the
    // hat, or to the torn edge of the brim, is straw.)
    bool within = !gl_FrontFacing || vInside > 0.02;
    if (within || length(vLocal.xz) > 0.34 || vLocal.y > 0.3) band = 0.0;
    // (Turned over, the crown's wall inside bellies out as wide as the brim begins: it is still crown.)
    if (uTip > 0.02 && within && length(vLocal.xz) < 0.37 && vLocal.y > 0.06) brim = 0.0;
    vec3 n = normalize(vNormal);
    if (!gl_FrontFacing) n = -n;
    float light = clamp(dot(n, normalize(uLight)), 0.0, 1.0);

    // Dune ripples: long, wavy ridges bent by slow noise and broken here and there, so they read as
    // sand. Each ripple's windward face catches the light; its lee falls into shade.
    // (Moved as the band's are: drifting, and parting round the pointer; less, as the crown's curve draws them out more.)
    float swell;
    vec2 push;
    felt(gl_FragCoord.xy / uScale, swell, push);
    vec3 straw = vLocal + uToHat * vec3(uDrift - push * .45, 0.0);
    vec2 p = straw.xz;
    float bend = noise(p * 5.0) * 2.4 + noise(p * 13.0 + 4.0) * 0.9 + noise(p * 31.0) * 0.25 + swell * .8;
    float along = p.x * 0.35 + p.y + straw.y * 0.6;
    float wave = fract(along * 85.0 + bend * 3.0);
    float lee = smoothstep(0.45, 0.6, wave) * (1.0 - smoothstep(0.9, 1.0, wave));
    float breakup = smoothstep(0.25, 0.55, noise(p * 22.0 + 9.0));

    // A hard split between the lit and shaded sides, as a two-colour print has.
    float tone = smoothstep(0.25, 0.6, light) * 0.85 + 0.15;
    tone -= lee * mix(0.5, 0.75, light) * mix(0.4, 1.0, breakup) * (1.0 - band);
    tone += flank(push) * (1.0 - band);
    // The hollow of the crown, and the brim's underside, sit in their own shadow.
    if (!gl_FrontFacing) tone *= 0.3;
    // Turned over (uTip), its hollow is dark, the darker the deeper.
    float hollow = uTip * step(.5, vInside) * (1.0 - brim) * smoothstep(0.02, 0.2, vLocal.y);
    tone *= 1.0 - 0.9 * hollow;

    // Grain: the tone becomes a scatter of lit and shaded specks, as ink on paper.
    float grain = hash(floor(gl_FragCoord.xy));
    float lit = step(grain * 0.7 + 0.15, tone);
    float deep = step(tone, grain * 0.35);

    vec3 shade = mix(mix(uCrownShade, uBrimShade, brim), uBandShade, band);
    vec3 face = mix(mix(uCrown, uBrim, brim), uBand, band);
    vec3 color = mix(shade, face, lit);
    color = mix(color, mix(uInk, shade, 0.45), deep);
    color = mix(color, mix(uInk, shade, 0.6), lee * breakup * (1.0 - band) * (1.0 - lit) * 0.7);
    color = mix(color, uInk, hollow * 0.8);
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
  varying vec2 vUv;
  ${NOISE}
  ${FELT}

  void main() {
    float edge = texture2D(uEdge, vec2(vUv.x, 0.5)).r;
    if (vUv.y < edge) discard;
    // In CSS pixels, so the ripples keep the brim's size on any screen.
    vec2 at = gl_FragCoord.xy / uScale;
    float swell;
    vec2 push;
    felt(at, swell, push);
    vec2 p = at + uDrift - push * .42;
    vec2 q = p / 140.0;
    float bend = noise(q) * 2.4 + noise(q * 2.6 + 4.0) * 0.9 + noise(q * 6.2) * 0.25 + swell * .95;
    float wave = fract((p.y + p.x * 0.35) / 7.0 + bend * 3.0);
    float lee = smoothstep(0.45, 0.6, wave) * (1.0 - smoothstep(0.9, 1.0, wave));
    float breakup = smoothstep(0.25, 0.55, noise(q * 4.4 + 9.0));
    // Lit as the brim's upper face is, with a slow swell of light across it, and a little shade
    // gathering along the edge, as under the lip of a brim.
    float tone = 0.8 + (noise(q * 0.35) - 0.5) * 0.25;
    tone -= smoothstep(0.06, 0.0, vUv.y - edge) * 0.45;
    tone += flank(push);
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

/** Turned over, its hollow up and toward the reader: how far from how it lies (rad), and how far it is held up (its units). */
const TIP = { x: -2.93, z: .06, y: .06 };

export default class FooterHat {
  constructor(canvas) {
    /** Turned over to be tossed into, and giving under what lands in it: 0 → 1, set by the contact (useCoin). */
    this.tip = this.give = 0;
    this.trail = Array.from({ length: TRAIL }, () => new THREE.Vector3());
    // (One trail, one drift, one scale: the band's and the hat's.)
    const shared = { uTrail: { value: this.trail }, uDrift: { value: new THREE.Vector2() }, uScale: { value: 1 } };
    /** What it has the page to: the contact scrolls to it. */
    this.canvas = this.slot = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(pixelRatio());
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.autoClear = false;
    // A context the browser took away and gave back: draw again.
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
        uInk: colour(HAT.ink), uLight: { value: new THREE.Vector3(-.5, .9, .45) }, uTip: { value: 0 }, uToHat: { value: new THREE.Matrix3() }, ...shared,
      },
    });
    this.edge = null;
    this.band = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      vertexShader: BAND_VERTEX, fragmentShader: BAND_FRAGMENT, depthTest: false, depthWrite: false,
      uniforms: { uEdge: { value: null }, uBrim: colour(HAT.brim), uBrimShade: colour(HAT.brimShade), uInk: colour(HAT.ink), ...shared },
    }));
    this.band.frustumCulled = false;
    this.bandScene = new THREE.Scene();
    this.bandScene.add(this.band);

    // (As finely as the other canvases, as that changes: webgl/frameBudget.)
    this.refine = () => { this.renderer.setPixelRatio(pixelRatio()); this.resize(); };
    window.addEventListener('quality', this.refine);

    // Drawn once a frame is due and the footer is on screen; and on each step of the page's parallax, which turns
    // the camera a little round the hat toward the pointer, and which the straw drifts with (pose).
    this.tick = this.tick.bind(this);
    this.stopParallax = onParallax(() => this.wake());
    this.move = this.move.bind(this);
    // (Heard on what holds it, so that the words laid over it do not cut the pointer off from it.)
    this.field = canvas.parentElement;
    if (!reducedMotion) this.field.addEventListener('pointermove', this.move, { passive: true });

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
      // (Its place in the scene is always there, for the contact to ask after: `mouth`. The hat itself is not.)
      this.mesh.removeFromParent();
      this.resize();
      // Compiled before it is wanted, so that coming near is no stall.
      afterLoader(() => { if (!this.disposed) for (const object of [this.mesh, this.band]) this.renderer.compileAsync(object, this.camera, this.scene).catch(() => {}); }, 'the footer hat');
      if (this.near) this.setNear(true);
    }, () => {});
  }

  /** Whether the foot of the page is near: the hat is had for it, or let go. */
  setNear(near) {
    this.near = near;
    if (!this.mesh || this.disposed) return;
    if (!near) { dropHat(this); return; }
    wearHat(this, () => {
      this.hat.add(this.mesh);
      this.resize();
      this.wake();
    }, () => { this.mesh.removeFromParent(); });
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
    // (From a CSS pixel to the hat's own units.)
    this.unit = 2 * 6 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) / this.camera.zoom / h / this.hat.scale.x;
    // The band's edge is measured against the hat at rest, so it does not shift as the hat leans.
    this.hat.rotation.copy(this.rest);
    this.hat.position.y = 0;
    const measured = `${w}|${h}|${this.camera.zoom}`;
    if (measured !== this.measured) { this.measureEdge(w, h); this.measured = measured; }
    // (Until the hat is had, nothing is drawn.)
    if (!this.mesh.parent) return;
    this.pose();
    this.draw();
  }

  /**
   * The band's lower edge, per column, as a height up the sheet (0 at the foot, 1 at the head): a
   * rolling line across the top, coming down in soft shoulders to the hat's brim in the middle.
   */
  measureEdge(w, h) {
    // Where the hat's brim sits in each column (one to a CSS pixel): the lowest point of its silhouette, found from its
    // own edges. (It was drawn, and read back from the GPU: a page scrolling to the form stood still for it.)
    const width = Math.max(1, Math.round(w)), hat = new Float32Array(width).fill(2);
    aim(this.camera, this._origin ??= new THREE.Vector3(), 6, 0);
    this.hat.updateMatrixWorld(true);
    const { position } = this.mesh.geometry.attributes, index = this.mesh.geometry.index, p = new THREE.Vector3();
    // (By hand: the hat may not be in the scene yet.)
    const matrix = new THREE.Matrix4().multiplyMatrices(this.hat.matrixWorld, new THREE.Matrix4().compose(this.mesh.position, this.mesh.quaternion, this.mesh.scale));
    const xs = new Float32Array(position.count), ys = new Float32Array(position.count);
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i).applyMatrix4(matrix).project(this.camera);
      xs[i] = (p.x + 1) / 2 * width - .5;
      ys[i] = (p.y + 1) / 2;
    }
    const side = (a, b) => {
      if (xs[a] > xs[b]) [a, b] = [b, a];
      const from = Math.max(0, Math.ceil(xs[a])), to = Math.min(width - 1, Math.floor(xs[b])), slope = (ys[b] - ys[a]) / (xs[b] - xs[a] || 1);
      for (let x = from; x <= to; x++) hat[x] = Math.min(hat[x], ys[a] + (x - xs[a]) * slope);
    };
    const count = index ? index.count : position.count, at = i => (index ? index.getX(i) : i);
    for (let i = 0; i < count; i += 3) { const a = at(i), b = at(i + 1), c = at(i + 2); side(a, b); side(b, c); side(c, a); }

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

  move(event) {
    if (event.pointerType === 'touch') return;
    const box = this.canvas.getBoundingClientRect(), x = event.clientX - box.left, y = box.bottom - event.clientY, head = this.trail[this.at ?? 0];
    // (A place of its own each few pixels; between them, the last is moved along.)
    if (head.z > 0 && Math.hypot(head.x - x, head.y - y) < 26) { head.x = x; head.y = y; }
    else { this.at = ((this.at ?? 0) + 1) % TRAIL; this.trail[this.at].set(x, y, .02); }
    this.moved = performance.now();
    this.wake();
  }

  /** What moves by itself, `dt` s on: the straw closing where the pointer was. Whether it still is. */
  settle(dt, now) {
    let felt = false;
    // (Rising under the pointer as it goes, and sinking where it has been.)
    this.trail.forEach((p, i) => {
      if (i === this.at && now - this.moved < 160) p.z += (1 - p.z) * (1 - Math.exp(-dt * 7));
      else p.z = p.z < .006 ? 0 : p.z * Math.exp(-dt * 1.7);
      if (p.z) felt = true;
    });
    return felt;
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
    const felt = this.settle(THREE.MathUtils.clamp((now - this.last) / 1000, .001, .04), now);
    this.last = now;
    this.pose();
    this.draw();
    if (felt && !this.frame) this.frame = requestAnimationFrame(this.tick);
  }

  /** The hat at rest, the straw drifted with the pointer, and the camera turned a little toward the pointer (lib/parallax). */
  pose() {
    if (!this.hat) return;
    this.hat.rotation.copy(this.rest);
    this.material.uniforms.uTip.value = THREE.MathUtils.clamp(this.tip, 0, 1);
    this.hat.rotation.x += this.tip * TIP.x;
    this.hat.rotation.z += this.tip * TIP.z;
    this.hat.position.y = this.tip * TIP.y - this.give * .22;
    aim(this.camera, this._origin ??= new THREE.Vector3(), 6);
    const u = this.material.uniforms;
    u.uDrift.value.set(parallax.x * 26, -parallax.y * 16);
    u.uToHat.value.setFromMatrix4((this._turn ??= new THREE.Matrix4()).makeRotationFromEuler(this.hat.rotation)).transpose().multiplyScalar(this.unit);
  }

  /** Where the hat's hollow is on the screen just now, and how wide: `{ x, y, r }` (px), or null before it is in. */
  mouth() {
    if (!this.hat) return null;
    const box = this.canvas.getBoundingClientRect(), at = p => {
      p.applyMatrix4(this.hat.matrixWorld).project(this.camera);
      return [box.left + (p.x + 1) / 2 * box.width, box.top + (1 - p.y) / 2 * box.height];
    };
    this.hat.updateMatrixWorld(true);
    const [x, y] = at(new THREE.Vector3(0, -.12, 0)), [ex, ey] = at(new THREE.Vector3(0, -.12, .26));
    const [fx, fy] = at(new THREE.Vector3(.26, -.12, 0));
    return { x, y, r: Math.max(Math.hypot(ex - x, ey - y), Math.hypot(fx - x, fy - y)) };
  }

  draw() {
    if (!this.mesh.parent) return;
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.clear();
    this.renderer.render(this.bandScene, this.camera);
    this.renderer.clearDepth();
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.disposed = true;
    dropHat(this);
    cancelAnimationFrame(this.frame);
    this.stopRecovery();
    window.removeEventListener('quality', this.refine);
    this.stopParallax();
    this.field.removeEventListener('pointermove', this.move);
    this.material.dispose();
    this.band.geometry.dispose();
    this.band.material.dispose();
    this.edge?.dispose();
    this.renderer.dispose();
  }
}
