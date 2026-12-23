import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { SURFACE_LIGHTING } from '../hero/lighting.glsl.js';
import { tabLine } from './puzzle.js';
import monogram from '../../assets/monogram-letters.svg';

/**
 * The coin in the contact: what the ring closes back into (DotStage joinPlace, moreTransition joinTransition), and what
 * is tossed into the hat. It is the page's own coin, the same size, metal and light (Band's, shut: one is swapped for the
 * other unseen), and it stays plain: `strike` 0 → 1 only presses a small mark into it, tone on tone, seen by the light
 * in it. On the face the SA monogram; on the back the straw hat it is tossed into.
 *
 * The mark is not a picture of relief: it is kept as distances from its edges (relief), and lit as the metal is, so the
 * light moves in it as the coin turns.
 *
 * It is the reader's idea, as the process has it (PuzzleBoard): cut along the same jigsaw line, it comes apart into four
 * pieces round Saad's own in the middle, and each answer in the form puts one back (useCoin). Uncut, it is one mesh;
 * cut (`open`), it is the five of them, each cut edge lit (`glow`) as it is made or shut.
 */
const HALF = .1257, CORNER = .026;

/** Exact distance to the nearest set point, squared, along one line (Felzenszwalb and Huttenlocher). */
function line(f, n, d, v, z) {
  let k = 0;
  v[0] = 0; z[0] = -Infinity; z[1] = Infinity;
  for (let q = 1; q < n; q++) {
    let s;
    do { const p = v[k]; s = (f[q] + q * q - f[p] - p * p) / (2 * (q - p)); } while (s <= z[k] && --k > -1);
    v[++k] = q; z[k] = s; z[k + 1] = Infinity;
  }
  for (let q = 0, j = 0; q < n; q++) { while (z[j + 1] < q) j++; d[q] = (q - v[j]) ** 2 + f[v[j]]; }
}
/** How far inside its shape each point of a canvas is (px; 0 outside). */
function inside(canvas, smooth) {
  const n = canvas.width, alpha = canvas.getContext('2d').getImageData(0, 0, n, n).data;
  const grid = new Float32Array(n * n), f = new Float32Array(n), d = new Float32Array(n), v = new Int32Array(n), z = new Float32Array(n + 1);
  for (let i = 0; i < n * n; i++) { const a = alpha[i * 4 + 3] / 255; grid[i] = a <= 0 ? 0 : a >= 1 ? 1e9 : a * a; }
  for (let x = 0; x < n; x++) { for (let y = 0; y < n; y++) f[y] = grid[y * n + x]; line(f, n, d, v, z); for (let y = 0; y < n; y++) grid[y * n + x] = d[y]; }
  for (let y = 0; y < n; y++) { for (let x = 0; x < n; x++) f[x] = grid[y * n + x]; line(f, n, d, v, z); for (let x = 0; x < n; x++) grid[y * n + x] = Math.sqrt(Math.min(d[x], 1e6)); }
  // (Smoothed a little: the steps of its pixels would show as ribs along every bevel.)
  for (let pass = 0; pass < smooth; pass++) {
    for (let y = 0; y < n; y++) { for (let x = 0; x < n; x++) f[x] = grid[y * n + x]; for (let x = 2; x < n - 2; x++) grid[y * n + x] = (f[x - 2] + 4 * f[x - 1] + 6 * f[x] + 4 * f[x + 1] + f[x + 2]) / 16; }
    for (let x = 0; x < n; x++) { for (let y = 0; y < n; y++) f[y] = grid[y * n + x]; for (let y = 2; y < n - 2; y++) grid[y * n + x] = (f[y - 2] + 4 * f[y - 1] + 6 * f[y] + 4 * f[y + 1] + f[y + 2]) / 16; }
  }
  return grid;
}

const sheet = n => { const canvas = document.createElement('canvas'); canvas.width = canvas.height = n; return canvas; };
/** The straw hat, side on and a little from above: brim, crown, the ribbon between them, and the straw's rows cut in. */
function hat(g, n) {
  const u = n / 2;
  g.save();
  g.translate(u, u);
  g.scale(u, u);
  g.beginPath();
  g.ellipse(0, .15, .57, .165, 0, 0, Math.PI * 2);
  g.fill();
  g.globalCompositeOperation = 'destination-out';
  g.beginPath(); g.ellipse(0, .105, .335, .105, 0, 0, Math.PI * 2); g.fill();
  g.globalCompositeOperation = 'source-over';
  const crown = (x, top, foot, dip) => { g.beginPath(); g.moveTo(-x, foot); g.bezierCurveTo(-x * .98, top, -x * .55, top - .13, 0, top - .13); g.bezierCurveTo(x * .55, top - .13, x * .98, top, x, foot); g.quadraticCurveTo(0, foot + dip, -x, foot); g.closePath(); };
  crown(.3, -.24, .1, .15); g.fill();
  g.globalCompositeOperation = 'destination-out';
  g.lineWidth = .016;
  // The ribbon's two edges, the crown's rows, the brim's.
  for (const y of [-.035, .068]) { g.beginPath(); g.moveTo(-.34, y - .01); g.quadraticCurveTo(0, y + .14, .34, y - .01); g.stroke(); }
  g.lineWidth = .009;
  for (const y of [-.105, -.175, -.245]) { g.beginPath(); g.moveTo(-.32, y); g.quadraticCurveTo(0, y + .11, .32, y); g.stroke(); }
  for (const s of [.8, .9]) { g.beginPath(); g.ellipse(0, .15, .57 * s, .165 * s, 0, 0, Math.PI * 2); g.stroke(); }
  g.restore();
}

/** One side's mark, as distances from its edges, in radii. */
async function relief(side, n) {
  const mark = sheet(n), m = mark.getContext('2d', { willReadFrequently: true });
  if (side) { m.translate(n * .29, n * .29); m.scale(.42, .42); hat(m, n); }
  else {
    const image = new Image();
    image.src = monogram;
    await image.decode();
    // (Its ink is 752 × 782 of its 972 box, a little off its middle: set by its ink.)
    const size = n * .32, k = size / 972;
    m.drawImage(image, n / 2 - (100 + 376) * k, n / 2 - (84.7 + 391) * k, size, size);
  }
  // (Each a moment's work, a frame let through between them.)
  const breath = () => new Promise(done => setTimeout(done, 40));
  await breath();
  const from = inside(mark, 4);
  await breath();
  const data = new Uint16Array(n * n), unit = 2 / n;
  // (Rows from the foot up, as a texture reads them.)
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) data[y * n + x] = THREE.DataUtils.toHalfFloat(from[(n - 1 - y) * n + x] * unit);
  const texture = new THREE.DataTexture(data, n, n, THREE.RedFormat, THREE.HalfFloatType);
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/** The middle piece's radius (the ring's own hole: Band), the pieces' bevel, in the coin's radii. */
const MIDDLE = .5, BEVEL = .018, QUARTER = Math.PI / 2;
/** Where each of the four goes when it is out, in the order they are put back (from the top left, clockwise): how far, and its lean. */
const OUT = { far: .3, near: .12, leans: [[.3, -.2, .16], [-.22, -.34, -.12], [.26, .24, .14], [-.3, .3, -.15]] };
const FIRST = [1, 0, 3, 2];

/** The five outlines, y up: the four round the middle, then the middle. Each shares its neighbours' lines point for point. */
function outlines() {
  const seam = tabLine({ at: .52, neck: .1, rise: .17, head: .145 });
  const round = tabLine({ at: .5, neck: .068, rise: .1, head: .092 });
  // (The straight either side of the tab follows the circle: in short steps, none too near a corner for the bevel.)
  const arc = [];
  round.forEach((p, i) => {
    arc.push(p);
    const q = round[i + 1];
    if (q && p[1] === 0 && q[1] === 0 && q[0] - p[0] > .2) for (let k = 1; k < 8; k++) arc.push([p[0] + (q[0] - p[0]) * k / 8, 0]);
  });
  const along = k => seam.map(([x, y]) => {
    const a = k * QUARTER, r = MIDDLE + (1 - MIDDLE) * x, off = (1 - MIDDLE) * y;
    return [Math.cos(a) * r - Math.sin(a) * off, Math.sin(a) * r + Math.cos(a) * off];
  });
  const inner = k => arc.map(([x, y]) => {
    const a = (k + x) * QUARTER, r = MIDDLE + y * MIDDLE * QUARTER;
    return [Math.cos(a) * r, Math.sin(a) * r];
  });
  const rim = k => Array.from({ length: 47 }, (_, i) => { const a = (k + (i + 1) / 48) * QUARTER; return [Math.cos(a), Math.sin(a)]; });
  const quarter = k => [...along(k), ...rim(k), ...along(k + 1).reverse(), ...inner(k).reverse().slice(1, -1)];
  return [...FIRST.map(quarter), [0, 1, 2, 3].flatMap(k => inner(k).slice(0, -1))];
}

const VERTEX = /* glsl */ `
varying vec3 vView, vAt, vNormal, vX, vY, vZ;
void main() {
  vAt = position;
  vNormal = normal;
  vX = normalMatrix * vec3(1.0, 0.0, 0.0);
  vY = normalMatrix * vec3(0.0, 1.0, 0.0);
  vZ = normalMatrix * vec3(0.0, 0.0, 1.0);
  vec4 view = modelViewMatrix * vec4(position, 1.0);
  vView = view.xyz;
  gl_Position = projectionMatrix * view;
}
`;

const FRAGMENT = /* glsl */ `
uniform vec3 uColor, uShade, uHighlight, uHot;
uniform float uRoughness, uStrike, uWeld, uTexel, uCut, uGlow;
uniform sampler2D uFront, uBack;
varying vec3 vView, vAt, vNormal, vX, vY, vZ;
${SURFACE_LIGHTING}
const float HALF = ${HALF};
float marked(vec2 p, float back) { vec2 uv = p * .5 + .5; return back > .5 ? texture2D(uBack, uv).r : texture2D(uFront, uv).r; }
/** How deep the mark is pressed at p (radii): a soft shoulder, and a flat floor. */
float pressed(vec2 p, float back) { return -.011 * smoothstep(0.0, .017, marked(p, back)); }
void main() {
  float side = vAt.z < 0.0 ? -1.0 : 1.0, back = side < 0.0 ? 1.0 : 0.0;
  // (The back is read turned over sideways: its left is the face's right.)
  vec2 p = vec2(vAt.x * side, vAt.y);
  float r = length(p), flatness = step(.9, abs(vNormal.z));
  vec3 n = normalize(vX * vNormal.x + vY * vNormal.y + vZ * vNormal.z);
  float tone = 1.0, dark = 1.0 - smoothstep(.05, .2, dot(uColor, vec3(.2126, .7152, .0722)));
  // (A cut edge: its bevel and its side. Before it is cut it is lit as the face it lies in.)
  float edge = uCut * step(r, .975) * (1.0 - step(HALF - .0006, abs(vAt.z)));
  if (uCut > .5 && abs(vAt.z) > HALF - .0006) { n = normalize(vZ) * side; flatness = 1.0; }
  if (flatness > .5 && uStrike > 0.0 && r < .7) {
    float e = max(uTexel, length(fwidth(p)) * .5), h = pressed(p, back);
    vec2 slope = vec2(pressed(p + vec2(e, 0.0), back) - h, pressed(p + vec2(0.0, e), back) - h) / e * uStrike;
    n = normalize(vX * (-slope.x * side) + vY * (-slope.y) + vZ * side);
    // (Less light finds its way to the floor of it.)
    // (On a dark coin less light would not be seen: there it catches more.)
    tone += mix(-.17, 1.1, dark) * smoothstep(.002, .014, marked(p, back)) * uStrike;
  }
  vec3 color = shadeSurface(vView, n) * (tone + dark * edge * .9);
  // The weld where the ring shut round its middle, cooling.
  float seam = abs(r - .5), weld = (1.0 - smoothstep(.007, .016, seam) + exp(-seam * seam / .0022) * .5) * .7 * uWeld * flatness;
  color = mix(color, uHot, clamp(max(weld, edge * uGlow), 0.0, 1.0));
  gl_FragColor = vec4(color, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export class Medal {
  constructor(scene) {
    const profile = [];
    const corner = (from, z, way) => { for (let i = 0; i <= 6; i++) { const a = from + i / 6 * Math.PI / 2; profile.push([1 - CORNER + Math.cos(a) * CORNER, z + Math.sin(a) * CORNER * way]); } };
    profile.push([0, -HALF], [1 - CORNER - .001, -HALF]);
    corner(-Math.PI / 2, -HALF + CORNER, 1);
    corner(0, HALF - CORNER, 1);
    profile.push([1 - CORNER - .001, HALF], [0, HALF]);
    const geometry = new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), 200);
    // (Turned about y as three makes it: stood up to face the reader, as the coin is.)
    geometry.rotateX(Math.PI / 2);
    const blank = new THREE.DataTexture(new Uint8Array(4), 1, 1);
    blank.needsUpdate = true;
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERTEX, fragmentShader: FRAGMENT, side: THREE.DoubleSide,
      uniforms: {
        uColor: { value: new THREE.Color() }, uShade: { value: new THREE.Color() }, uHighlight: { value: new THREE.Color() },
        uHot: { value: new THREE.Color() }, uRoughness: { value: .46 },
        uStrike: { value: 0 }, uWeld: { value: 0 }, uTexel: { value: 1 / 512 }, uCut: { value: 0 }, uGlow: { value: 0 },
        uFront: { value: blank }, uBack: { value: blank },
      },
    });
    this.group = new THREE.Group();
    this.whole = new THREE.Mesh(geometry, this.material);
    this.turner = new THREE.Group();
    this.turner.add(this.whole);
    this.group.add(this.turner);
    const depth = 2 * (HALF - BEVEL);
    this.pieces = outlines().map((outline, i) => {
      const cut = new THREE.ExtrudeGeometry(new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y))), {
        depth, bevelEnabled: true, bevelThickness: BEVEL, bevelSize: BEVEL, bevelOffset: -BEVEL, bevelSegments: 4, curveSegments: 1,
      });
      cut.translate(0, 0, -depth / 2);
      const smooth = toCreasedNormals(cut, .7);
      if (smooth !== cut) cut.dispose();
      const material = new THREE.ShaderMaterial({
        vertexShader: VERTEX, fragmentShader: FRAGMENT, side: THREE.DoubleSide,
        uniforms: { ...this.material.uniforms, uCut: { value: 1 }, uGlow: { value: 0 } },
      });
      const mesh = new THREE.Mesh(smooth, material), a = (FIRST[i] + .5) * QUARTER;
      mesh.userData.middle = i < 4 ? new THREE.Vector3(Math.cos(a) * .72, Math.sin(a) * .72, 0) : new THREE.Vector3();
      mesh.visible = false;
      this.turner.add(mesh);
      return mesh;
    });
    this.group.visible = false;
    scene.add(this.group);
  }

  /** Its marks worked out, one side and then the other (a moment's work each: called when the page is quiet). */
  async engrave(size = 1024) {
    if (this.engraved) return;
    this.engraved = true;
    const u = this.material.uniforms;
    u.uTexel.value = 2 / size;
    u.uFront.value = await relief(0, size);
    u.uBack.value = await relief(1, size);
    this.version = 1;
  }

  paint(palette) {
    const u = this.material.uniforms;
    u.uColor.value.set(palette.figure);
    u.uShade.value.set(palette.figureShade);
    u.uHighlight.value.set(palette.figureHighlight);
    u.uHot.value.set(palette.accent);
  }

  /**
   * This frame: at (x, y) on the screen (px), of radius r; turned over by `spin`, leaning `tiltX`, `tiltY` (rad). Cut if
   * `open`; then how far `out` each of the four is, and how its cut edges `glow`.
   */
  place({ x, y, r, spin, tiltX, tiltY, strike, weld, open = 0, out = [0, 0, 0, 0], glow = [0, 0, 0, 0] }) {
    this.group.visible = true;
    this.group.position.set(x, -y, 0);
    this.group.scale.setScalar(r);
    this.group.rotation.set(tiltX, tiltY, 0);
    this.turner.rotation.y = spin;
    this.whole.visible = open <= 0;
    this.pieces.forEach((mesh, i) => {
      mesh.visible = open > 0;
      if (!mesh.visible) return;
      const away = out[i] ?? 0, { middle } = mesh.userData;
      mesh.material.uniforms.uGlow.value = glow[i] ?? Math.max(...glow);
      if (i === 4) return;
      const [a, b, c] = OUT.leans[i];
      mesh.rotation.set(a * away, b * away, c * away);
      // (Turned about its own middle, and drawn away from the coin's.)
      mesh.position.copy(middle).applyEuler(mesh.rotation).multiplyScalar(-1).add(middle);
      mesh.position.addScaledVector(middle, OUT.far / .72 * away);
      mesh.position.z += OUT.near * away;
    });
    const u = this.material.uniforms;
    u.uStrike.value = strike;
    u.uWeld.value = weld;
  }

  hide() { this.group.visible = false; }

  dispose() {
    this.whole.geometry.dispose();
    this.pieces.forEach(mesh => { mesh.geometry.dispose(); mesh.material.dispose(); });
    const u = this.material.uniforms;
    u.uFront.value.dispose();
    u.uBack.value.dispose();
    this.material.dispose();
  }
}
