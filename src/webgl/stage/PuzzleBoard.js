import { TEXTURE_CANVAS } from '../../lib/device.js';
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { SURFACE_LIGHTING } from '../hero/lighting.glsl.js';
import { discPieces } from './puzzle.js';
import { LABEL, fitLabel } from './puzzleLabels.js';
import { drawn, drawnFrom, turned, PROCESS_AT } from './processTransition.js';
import { blurPlane, channel } from '../../lib/canvasBlur.js';
import { mix } from '../../lib/math.js';

/**
 * The process's puzzle (DotStage stepProcess; components/process lays it out, processTransition has the
 * choreography): the coin itself, in nine pieces (puzzle discPieces), each a solid of the coin's own thickness and
 * bevel, in the coin's own material and light (the letters' colours, docs/brand.md "figure"), so that put together they are
 * the coin and the stage can hand one over for the other without a seam showing.
 *
 * The seams' bevels, as they shut (uReveal to 0), are lit more and more as the face is, so the coin reads as one; open,
 * they catch the light as any cut edge does. What is said on it is cut through to the ground behind (docs/brand.md
 * "ground"), so it reads in either scheme: across the face, what the coin says (uWords: coinWords, the stage's one
 * drawing); on each piece's back, what it is, whole, as big as its piece
 * allows. And far pieces sink a little into the ground's colour, never so far that what they say is lost.
 *
 * All of it in the stage's own world (a px a unit, y up, the screen at z 0), drawn in its own scene before the coin's.
 * The pieces hang from `pivot`, at the disc's middle, which turns as the coin opens so its layers show; their shadows,
 * on a wall far behind them all, do not turn with it.
 */
/** The wall the shadows fall on (of the disc's radius, behind the screen), and how far the light throws them. */
const WALL = { depth: 2.3, throw: .16 };
/**
 * The bevel round every piece, of a cell: under the narrowest neck of a tab (.068 of a cell), or the face inside it
 * folds over itself. (A touch less than the coin's own rim; the coin itself is shown whenever the puzzle is shut.)
 */
const BEVEL = .05;
/**
 * The seams cut into the coin (CARVE), a blade along each of the four lines between its cells: down the left, across
 * the foot, up the right, across the top, each starting `stagger` (of the cut) after the one before and taking `each`;
 * `a`, where the lines are (of the radius: the middle cell's half-width), and `reach`, where they meet the rim. Shared
 * with the shader (carveAt / CARVE_GLSL), which lights the blade where it is and the cut cooling behind it.
 */
const CARVE = { a: 1 / 3, reach: Math.sqrt(1 - 1 / 9), stagger: .18, each: .46, over: 1.15 };
/** When the blade comes to (x, y) on the coin (its radii): 0 → 1 through the cut. */
function carveAt(x, y) {
  const { a, reach, stagger, each } = CARVE;
  const d = [Math.abs(x + a), Math.abs(y + a), Math.abs(x - a), Math.abs(y - a)];
  const k = d.indexOf(Math.min(...d));
  const s = [(reach - y), (x + reach), (y + reach), (reach - x)][k] / (2 * reach);
  return k * stagger + each * Math.max(0, Math.min(1, s));
}
const CARVE_GLSL = /* glsl */ `
// When a blade first comes by: the earliest of the lines there, where two cross.
float cutAt(vec2 p) {
  float reach = ${CARVE.reach.toFixed(6)}, first = 9.0;
  vec4 d = abs(vec4(p.x, p.y, p.x, p.y) + vec4(1.0, 1.0, -1.0, -1.0) * ${CARVE.a.toFixed(6)});
  vec4 s = vec4(reach - p.y, p.x + reach, p.y + reach, reach - p.x) / (2.0 * reach);
  for (int k = 0; k < 4; k++) if (d[k] < .022) first = min(first, float(k) * ${CARVE.stagger.toFixed(3)} + ${CARVE.each.toFixed(3)} * clamp(s[k], 0.0, 1.0));
  return first;
}
float carveAt(vec2 p) {
  float a = ${CARVE.a.toFixed(6)}, reach = ${CARVE.reach.toFixed(6)};
  vec4 d = abs(vec4(p.x + a, p.y + a, p.x - a, p.y - a));
  float k = 0.0, s = reach - p.y, m = d.x;
  if (d.y < m) { m = d.y; k = 1.0; s = p.x + reach; }
  if (d.z < m) { m = d.z; k = 2.0; s = p.y + reach; }
  if (d.w < m) { k = 3.0; s = reach - p.x; }
  return k * ${CARVE.stagger.toFixed(3)} + ${CARVE.each.toFixed(3)} * clamp(s / (2.0 * reach), 0.0, 1.0);
}
`;
/**
 * The seams joined again, the cut's light run backwards (WELD). As a piece clicks in, light strikes at the knob of each
 * seam it shuts, splits and runs both ways along it (`each`, screens, from `lead` before the piece is right down), and
 * the seam stays lit behind it. Then the finale, in the lock (of it, 0 → 1): from the moment the middle lands (`from`) a
 * wave runs out from it to the rim (`out`), sealing every seam as it passes; and from there two sparks run round the
 * rim from the top (`rim`), and meet at the foot. The coin is whole.
 * A seam's number (weldTimes, WELD_GLSL): its line, as CARVE has them, by three, and which third of that line it is.
 */
const WELD = { each: .3, lead: .03, from: .25, out: .4, rim: [.6, .96] };
const WELD_GLSL = /* glsl */ `
// (x: which seam; y: how far from its knob's tip, along it, 0 → 1 at its ends.)
vec2 weldAt(vec2 p) {
  float a = ${CARVE.a.toFixed(6)};
  vec4 d = abs(vec4(p.x + a, p.y + a, p.x - a, p.y - a));
  float k = 0.0, s = p.y, m = d.x;
  if (d.y < m) { m = d.y; k = 1.0; s = p.x; }
  if (d.z < m) { m = d.z; k = 2.0; s = p.y; }
  if (d.w < m) { m = d.w; k = 3.0; s = p.x; }
  float third = clamp(floor((s + a) / (2.0 * a)), -1.0, 1.0);
  return vec2(k * 3.0 + third + 1.0, clamp((abs(s - third * 2.0 * a) + .2 - min(m, .2)) / (a + .2), 0.0, 1.0));
}
`;
/** When (m) each seam's light strikes: as the later of its two pieces comes down (the middle is there before them all). */
function weldTimes(pieces) {
  const lands = (c, r) => {
    const { order } = pieces.find(piece => piece.c === c && piece.r === r);
    return order < 0 ? -Infinity : drawnFrom(order) + PROCESS_AT.fly - WELD.lead;
  };
  const times = [];
  for (let third = 0; third < 3; third++) {
    times[third] = Math.max(lands(0, 2 - third), lands(1, 2 - third));
    times[3 + third] = Math.max(lands(third, 1), lands(third, 2));
    times[6 + third] = Math.max(lands(1, 2 - third), lands(2, 2 - third));
    times[9 + third] = Math.max(lands(third, 0), lands(third, 1));
  }
  return times;
}
/**
 * How far each piece goes as the coin opens: out from the middle (of the radius), and toward the reader (+) or back,
 * tipped a little. As a jigsaw's pieces only can, each first goes straight out of the coin toward the reader or back,
 * reaching its depth `sink` of the way through the opening, and only once clear of its neighbours' thickness (`slide`
 * of the way through) moves out from the middle and tips. Neighbours, and any two that are ever in front of each other,
 * are more than a piece's sweep apart in depth (the middle ahead, the sides behind, the corners further back), so a piece
 * turning over, as deep then as it is wide, passes none. (And the sides, which meet at a point, a thickness apart.)
 */
/**
 * Going out to their spots: on out from the middle a little further first (`push` of the radius, by `apart` of the way),
 * clear of each other; then each to its spot's depth (`deep`), and only then (from `slide`) out to its spot, so none
 * passes another at its depth, nor crosses another's way at its own.
 */
const SCATTER = { push: .25, apart: .35, deep: [.2, .62], slide: .45 };
const OPEN = { out: .3, depth: [.45, -.35, -.72, -.38, -.75, -1.55, -1.6, -1.6, -1.55], tip: .16, sink: .5, slide: .5 };
/** The view as the coin opens: turned about its upright (rad) and tipped back, less on an upright screen. */
const VIEW = { wide: { yaw: .44, pitch: .18 }, tall: { yaw: .26, pitch: .12 } };
/**
 * As each piece comes back in (of its way, 0 → 1): it lies on its spot until the one before it is face up and on its
 * way into its place (so none rises beside one turning over, or in its way), rises toward the reader (`rise`, to `bow`
 * of the radius, the second of each step's two `level` higher, so two on their way at once never meet; and wherever its
 * way passes within `near` of the radius of one still lying on its spot, `over` of the radius above that one, room to
 * turn over there), levelling (by `flat`), and goes `round` the coin,
 * outside it, to straight out beyond its own place (`out` of the radius), then `into` over its place, so it never
 * passes over another's place; there it comes down (`hover`) to just over its neighbours (`clear` of the radius over
 * their thickness), face up (`turn`, while still out beyond the coin), having shown what it is most of the way; then it
 * goes straight down into its place, its knobs into its neighbours' sockets.
 */
const DRAW = {
  bow: .6, level: .5, rise: [.44, .54], round: [.48, .76], out: 1, into: [.7, .88], hover: [.76, .88],
  flat: [.44, .76], turn: [.54, .74], clear: .04, over: .9, near: 1.1,
};
/**
 * The middle, the coin's heart (screens from the lock's start): turned over to what it is as the coin opens, it lies face
 * down in its own place while the eight are away and drawn back in round it (its cut is the same either way across:
 * puzzle discPieces). Face up last of all: straight out of its place toward the reader (`lift`), clear of the eight's
 * thickness and of its own sweep as it turns over, over (`up`), and straight back down into its place (`down`).
 */
const HEART = { lift: [-.22, -.1], up: [-.1, .04], down: [.04, .16] };
/** How far a far piece sinks into the ground's colour, at most (so what it says still reads). */
const FOG = .2;
/** The light, in the view's own terms: where it is as the coin is everywhere else, and low across the face from the left. */
const KEY = { up: new THREE.Vector3(-.65, 1.1, 1.3).normalize(), low: new THREE.Vector3(-1, .16, .12).normalize() };

const VERTEX = /* glsl */ `
attribute vec2 aDisc;
attribute float aCarve, aJoin;
uniform float uReveal, uCarve, uFace, uFront;
varying vec3 vView, vOwn;
varying vec2 vDisc;
varying float vBack;
void main() {
  vDisc = aDisc;
  vBack = normal.z < -.5 ? 1.0 : 0.0;
  vOwn = normal;
  // (Shut, or not yet cut there, a seam's bevel and sides lie flush in the face.)
  float cut = uReveal * smoothstep(aCarve, aCarve + .035, uCarve) * smoothstep(uFront, uFront + .06, length(aDisc));
  vec3 at = position;
  // (Only the coin's own rim keeps its round.)
  at.z = mix(at.z, (at.z >= 0.0 ? 1.0 : -1.0) * uFace, (1.0 - cut) * aJoin);
  vec4 view = modelViewMatrix * vec4(at, 1.0);
  vView = view.xyz;
  gl_Position = projectionMatrix * view;
}
`;
// (The coin's light, from wherever uKey has it, as rough as the coin's face or rim.)
const LIGHTING = SURFACE_LIGHTING
  .replace('vec3 key = normalize(vec3(-0.65, 1.1, 1.3));', 'vec3 key = uKey;')
  .replaceAll('uColor', 'surface')
  .replaceAll('uRoughness', 'roughness');
const FRAGMENT = /* glsl */ `
uniform vec3 uColor, uHighlight, uGround, uKey, uHot;
uniform float uFog, uCarve, uReveal, uFront, uRim, uTurn;
uniform float uWeld[12];
uniform sampler2D uWords, uLabels, uSeams;
uniform mat3 normalMatrix;
varying vec3 vView, vOwn;
varying vec2 vDisc;
varying float vBack;
vec3 surface;
float roughness;
${LIGHTING}
${CARVE_GLSL}
${WELD_GLSL}
void main() {
  // Shut, or not yet cut there, a seam is not there at all: lit as the whole coin is there, flat, or round at its rim,
  // so the pieces read as one coin and nothing shows the blade where it has still to go.
  float away = length(vDisc), when = carveAt(vDisc);
  // (And shut again once the finale's wave has passed: uFront.)
  float from = min(when, cutAt(vDisc));
  float cut = uReveal * smoothstep(from, from + .035, uCarve) * smoothstep(uFront, uFront + .06, away);
  float bend = clamp((away - ${(1 - BEVEL / 1.5).toFixed(4)}) / ${(BEVEL / 1.5).toFixed(4)}, 0.0, 1.0);
  vec3 coin = vec3(vDisc / max(away, .001) * bend, sqrt(1.0 - bend * bend) * (vBack > .5 ? -1.0 : 1.0));
  vec3 own = normalize(mix(coin, normalize(vOwn), cut)), n = normalize(normalMatrix * own);
  float toward = own.z;
  // (The words run on over a seam's bevel, so a seam never breaks a letter; only a cut edge's side has none.)
  float front = smoothstep(.15, .4, toward), cap = smoothstep(.85, .99, abs(toward));
  roughness = mix(.32, .48, cap);
  surface = uColor;
  vec3 color = shadeSurface(vView, n);
  vec2 uv = vDisc * .5 + .5;
  // What it says, cut through to the ground: the words on its face, and on its back what it is (drawn mirrored, to
  // be read from behind).
  // (The words' canvas spans the face: .97 of the radius each way.)
  float said = front * texture2D(uWords, vDisc / (2.0 * .97) + .5).a + vBack * texture2D(uLabels, uv).a;
  color = mix(color, uGround, clamp(said, 0.0, 1.0));
  // The cut: a spark where the blade is along the seam, in the accent, white at its heart; behind it the line it has
  // cut, scorched dark and cooling; gone once the last is cut.
  vec4 seams = texture2D(uSeams, uv);
  float d = uCarve - when, live = 1.0 - smoothstep(1.0, ${CARVE.over.toFixed(2)}, uCarve);
  float blade = exp(-d * d / .0012), cooling = d > 0.0 ? exp(-d / .16) : 0.0;
  color = mix(color, uGround, clamp(seams.r * cooling * .75, 0.0, 1.0) * live);
  color = mix(color, uHot, clamp((seams.g * 1.6 + seams.r) * blade, 0.0, 1.0) * live);
  color += vec3(1.0) * seams.r * blade * .7 * live;
  // Joined again (WELD): the light run out along the seam from its knob, white at its heart, the seam left lit behind it
  // until the wave has sealed it. (Turned over, the middle lies mirrored in its place: uTurn.)
  vec2 weld = weldAt(vDisc * vec2(uTurn, 1.0));
  float run = 0.0;
  for (int i = 0; i < 12; i++) if (abs(weld.x - float(i)) < .5) run = uWeld[i];
  float past = run * 1.35 - weld.y, open = smoothstep(uFront - .02, uFront + .05, away);
  float spark = step(.001, run) * (1.0 - smoothstep(.85, 1.0, run)) * exp(-past * past / .012);
  float lit = step(.001, run) * smoothstep(0.0, .12, past) * open * (.5 + .5 * exp(-past / .3)) * mix(.3, 1.0, cap);
  // (Its glow drawn in as it comes to the end of the seam, where another starts.)
  float glow = seams.g * (1.0 - smoothstep(.55, .92, weld.y));
  color = mix(color, uHot, clamp((glow * 1.6 + seams.r) * spark + (glow * .45 + seams.r * .9) * lit, 0.0, 1.0));
  color += vec3(1.0) * seams.r * (spark * .8 + lit * .12);
  // The finale: the wave, brightest in the seams, a breath of it over the face; then the sparks round the rim.
  float wave = away - uFront, crest = exp(-wave * wave / .004) * smoothstep(0.0, .08, uFront);
  color = mix(color, uHot, clamp((seams.g * 1.6 + seams.r) * crest + crest * .16, 0.0, 1.0));
  color += vec3(1.0) * seams.r * crest * .8;
  float round = abs(atan(vDisc.x, vDisc.y)) / 3.14159265, behind = uRim * 1.25 - round;
  float race = exp(-behind * behind / .003), trail = behind > 0.0 ? exp(-behind / .22) : 0.0;
  float edge = smoothstep(.9, .985, away) * step(.0001, uRim) * (1.0 - smoothstep(.82, 1.0, uRim));
  color = mix(color, uHot, clamp(edge * (race + trail * .85), 0.0, 1.0));
  color += vec3(1.0) * edge * race * .7;
  color = mix(color, uGround, uFog);
  gl_FragColor = vec4(color, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
/** The uniforms every piece shares (the rest, its fog, are its own). */
const SHARED = ['uColor', 'uHighlight', 'uGround', 'uKey', 'uHot', 'uReveal', 'uCarve', 'uFace', 'uFront', 'uRim', 'uWeld', 'uWords', 'uLabels', 'uSeams'];

const clamp01 = v => Math.max(0, Math.min(1, v));
/**
 * `t` (0 → 1) of the way round the coin from (ax, ay) to (bx, by), about its middle: the short way round, its distance
 * from the middle going over evenly from the one's to the other's.
 */
const arc = (ax, ay, bx, by, t) => {
  const from = Math.atan2(ay, ax), to = Math.atan2(by, bx), d = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  const a = from + d * t, r = mix(Math.hypot(ax, ay), Math.hypot(bx, by), t);
  return [Math.cos(a) * r, Math.sin(a) * r];
};
const smooth = v => { const t = clamp01(v); return t * t * (3 - 2 * t); };
const smoother = v => { const t = clamp01(v); return t ** 3 * (t * (t * 6 - 15) + 10); };

/** A soft shadow, a rounded square blurred, for every piece to cast (in white: its material gives it its colour). */
function shadowTexture() {
  const S = 128, canvas = document.createElement('canvas');
  canvas.width = canvas.height = S;
  const c = canvas.getContext('2d', { willReadFrequently: true });
  c.fillStyle = '#fff';
  c.beginPath();
  c.roundRect(S * .24, S * .24, S * .52, S * .52, S * .12);
  c.fill();
  // White throughout; only how solid it is softens (lib/canvasBlur: no canvas filter, which Safari before 18 ignores).
  const image = c.getImageData(0, 0, S, S);
  const alpha = blurPlane(channel(image, 3), S, S, S * .09);
  for (let i = 0; i < alpha.length; i++) image.data.set([255, 255, 255, alpha[i]], i * 4);
  c.putImageData(image, 0, 0);
  return new THREE.CanvasTexture(canvas);
}

const bodyFace = () => getComputedStyle(document.documentElement).getPropertyValue('--font-body').trim() || 'sans-serif';

export class Puzzle {
  constructor() {
    this.scene = new THREE.Scene();
    this.group = new THREE.Group();
    this.group.visible = false;
    this.pivot = new THREE.Group();
    this.shades = new THREE.Group();
    this.group.add(this.shades, this.pivot);
    this.scene.add(this.group);
    this.labelCanvas = document.createElement('canvas');
    this.labelCanvas.width = this.labelCanvas.height = 1024;
    this.labels = new THREE.CanvasTexture(this.labelCanvas);
    // (Read at a slant as the pieces lie tipped: kept sharp.)
    this.labels.anisotropy = 8;
    this.seamCanvas = document.createElement('canvas');
    this.seamCanvas.width = this.seamCanvas.height = 512;
    this.seams = new THREE.CanvasTexture(this.seamCanvas);
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: {
        uColor: { value: new THREE.Color() }, uHighlight: { value: new THREE.Color() },
        uGround: { value: new THREE.Color() }, uKey: { value: KEY.up.clone() }, uHot: { value: new THREE.Color() },
        uReveal: { value: 0 }, uCarve: { value: 0 }, uFace: { value: 1 }, uFog: { value: 0 }, uTurn: { value: 1 },
        uFront: { value: -1 }, uRim: { value: 0 }, uWeld: { value: new Array(12).fill(0) },
        uWords: { value: null }, uLabels: { value: this.labels }, uSeams: { value: this.seams },
      },
    });
    this.shadow = shadowTexture();
    this.shadowMaterial = new THREE.MeshBasicMaterial({ map: this.shadow, color: new THREE.Color(), transparent: true, depthWrite: false });
    this.pieces = [];
    this.key = null;
  }

  /**
   * The coin in pieces, as components/process laid it out (`disc`: `{ x, y, r }`, its middle and radius on the pinned
   * screen; `spots`: where each of the eight goes, `{ x, y, z, rx, rz }`; `labels`: what each is, and `heart`, what
   * the middle is; `tall`, an upright
   * screen), each piece `thick` px through, as the coin is at that size. Made again only when that changes. Begun here,
   * and made by `step`, a part at a time.
   */
  begin(layout, thick) {
    this.layout = layout;
    this.tops = null;
    const { disc, labels } = layout, R = disc.r;
    const key = `${R.toFixed(2)}|${thick.toFixed(2)}|${layout.heart}|${labels.join('|')}`;
    if (key === this.key) return;
    this.key = key;
    this.clear();
    this.making = this.parts(R, thick);
  }

  /** Make the next part of what was begun (a few ms each); whether there is more of it to make. */
  step() {
    if (this.making?.next().done) this.making = null;
    return Boolean(this.making);
  }

  * parts(R, thick) {
    const { centre, ring, cell } = discPieces();
    yield;
    const bevel = Math.min(R * cell * BEVEL, thick * .45), depth = Math.max(.5, thick - bevel * 2);
    this.thick = thick;
    for (const [i, piece] of [centre, ...ring].entries()) {
      let geometry = new THREE.ExtrudeGeometry(new THREE.Shape(piece.outline.map(([x, y]) => new THREE.Vector2(x * R, y * R))), {
        // (Its bevel inside its line, so the coin's rim is where the coin's is; a hair over it, so no crack shows.)
        depth, steps: 1, curveSegments: 1,
        bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: .35 - bevel, bevelSegments: 3,
      });
      geometry.translate(0, 0, -depth / 2);
      geometry.deleteAttribute('uv');
      geometry.deleteAttribute('normal');
      geometry = mergeVertices(geometry);
      geometry.computeVertexNormals();
      // Where each point is on the coin (its radii).
      const position = geometry.attributes.position, count = position.count;
      const onDisc = new Float32Array(count * 2);
      // When the blade comes to it (CARVE); and whether it is on a cut (1), to lie flush in the face until then: if the
      // nearest point of its outline is on one (not the coin's own rim, which keeps its round).
      const carve = new Float32Array(count), join = new Float32Array(count);
      const line = new Float64Array(piece.outline.length * 3);
      piece.outline.forEach(([x, y], k) => line.set([x * R, y * R, Math.hypot(x + piece.home[0], y + piece.home[1]) < .995 ? 1 : 0], k * 3));
      for (let k = 0; k < count; k++) {
        const x = position.getX(k) / R + piece.home[0], y = position.getY(k) / R + piece.home[1];
        onDisc[k * 2] = x;
        onDisc[k * 2 + 1] = y;
        carve[k] = carveAt(x, y);
        const px = position.getX(k), py = position.getY(k);
        let near = Infinity;
        for (let o = 0; o < line.length; o += 3) {
          const dx = line[o] - px, dy = line[o + 1] - py, d = dx * dx + dy * dy;
          if (d < near) { near = d; join[k] = line[o + 2]; }
        }
      }
      geometry.setAttribute('aDisc', new THREE.BufferAttribute(onDisc, 2));
      geometry.setAttribute('aCarve', new THREE.BufferAttribute(carve, 1));
      geometry.setAttribute('aJoin', new THREE.BufferAttribute(join, 1));
      const material = this.material.clone();
      SHARED.forEach(name => { material.uniforms[name] = this.material.uniforms[name]; });
      const mesh = new THREE.Mesh(geometry, material);
      const shade = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.shadowMaterial.clone());
      shade.material.color = this.shadowMaterial.color;
      this.pivot.add(mesh);
      this.shades.add(shade);
      // (The eight in DOCK order, after the middle: which one it is of them, -1 for the middle.)
      this.pieces.push({ ...piece, mesh, shade, order: i - 1, far: Math.hypot(...piece.home) });
      yield;
      // (Where what it is goes on its back, worked out now and kept: puzzleLabels.)
      this.fit(this.pieces[i]);
      yield;
    }
    this.welds = weldTimes(this.pieces);
    /** Half a piece's thickness, face to face (px). */
    this.half = depth / 2 + bevel;
    this.material.uniforms.uFace.value = this.half;
    /** How far the middle comes out toward the reader to turn face up: its sweep, clear over its neighbours' faces (px). */
    const reach = Math.max(...centre.outline.map(([x]) => Math.abs(x))) * R + .35;
    this.lift = this.half + Math.hypot(reach, this.half) + R * DRAW.clear;
    this.drawLabels();
    yield;
    this.drawSeams();
  }

  /**
   * The lines the blade cuts (CARVE), over the coin (the canvas spans it, two radii across): in red the line itself, in
   * green a soft glow round it. Every seam once (each piece's outline, less where it is the coin's own rim).
   */
  drawSeams() {
    const canvas = this.seamCanvas, c = canvas.getContext('2d', { willReadFrequently: true }), S = canvas.width;
    c.fillStyle = '#000';
    c.fillRect(0, 0, S, S);
    c.strokeStyle = '#fff';
    c.lineWidth = S * .007;
    c.lineJoin = c.lineCap = 'round';
    const at = ([x, y], home) => [(x + home[0] + 1) / 2 * S, (1 - (y + home[1])) / 2 * S];
    this.pieces.forEach(({ outline, home }) => {
      c.beginPath();
      outline.forEach((p, i) => {
        const q = outline[(i + 1) % outline.length];
        const onRim = Math.hypot(p[0] + home[0], p[1] + home[1]) > .985 && Math.hypot(q[0] + home[0], q[1] + home[1]) > .985;
        if (onRim) return;
        c.moveTo(...at(p, home));
        c.lineTo(...at(q, home));
      });
      c.stroke();
    });
    const image = c.getImageData(0, 0, S, S), line = channel(image, 0), glow = blurPlane(line.slice(), S, S, S * .016);
    for (let i = 0, o = 0; i < line.length; i++) {
      image.data[o++] = line[i]; image.data[o++] = Math.min(255, glow[i] * 2.2); image.data[o++] = 0; image.data[o++] = 255;
    }
    c.putImageData(image, 0, 0);
    this.seams.needsUpdate = true;
  }

  /** Where what `piece` is goes on its back (puzzleLabels fitLabel), or null. */
  fit(piece) {
    const c = this.labelCanvas.getContext('2d', TEXTURE_CANVAS);
    const label = (piece.order < 0 ? this.layout?.heart : this.layout?.labels?.[piece.order])?.toUpperCase();
    if (!label) return null;
    // (Each line's width, of its size; a hair of space between the capitals.)
    c.font = `800 100px ${bodyFace()}`;
    c.letterSpacing = '4px';
    return fitLabel(piece, label, row => c.measureText(row).width / 100);
  }

  /**
   * What each piece is, on its back, whole (the eight their parts, the middle the coin's heart): in the body face's
   * capitals, on one line or a word to a line, in the middle of the piece's own clear room (puzzleLabels), and
   * mirrored, so it reads the right way round once the piece has turned over to it.
   * (The canvas spans the coin, two radii across; only the letters' shape is used: the shader cuts them through.)
   */
  drawLabels() {
    const canvas = this.labelCanvas, c = canvas.getContext('2d', TEXTURE_CANVAS), S = canvas.width, labels = this.layout?.labels;
    c.clearRect(0, 0, S, S);
    if (!labels || !this.ground) return;
    const body = bodyFace();
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = this.ground;
    this.pieces.forEach(piece => {
      const fitted = this.fit(piece);
      if (!fitted) return;
      const { rows, x, y, lean } = fitted, size = fitted.size * S / 2;
      c.font = `800 ${size.toFixed(1)}px ${body}`;
      c.letterSpacing = `${(size * .04).toFixed(1)}px`;
      c.save();
      c.translate((piece.home[0] + x + 1) / 2 * S, (1 - piece.home[1] - y) / 2 * S);
      c.rotate(-lean);
      c.scale(-1, 1);
      // (Set by the capitals' own middle: 'middle' would sit them high.)
      const { actualBoundingBoxAscent: rise, actualBoundingBoxDescent: fall } = c.measureText('H');
      rows.forEach((row, i) => c.fillText(row, size * .02, (i - (rows.length - 1) / 2) * size * LABEL.line + (rise - fall) / 2));
      c.restore();
    });
    this.labels.needsUpdate = true;
  }

  paint(palette) {
    const u = this.material.uniforms;
    u.uColor.value.set(palette.figure);
    u.uHighlight.value.set(palette.figureHighlight);
    u.uGround.value.set(palette.ground);
    u.uHot.value.set(palette.accent);
    this.shadowMaterial.color.set(palette.figureShade);
    this.ground = palette.ground;
    this.drawLabels();
    document.fonts?.ready.then(() => this.drawLabels());
  }

  /**
   * How high (px) the `order`th of the eight flies back in (DRAW): its level, or higher where its way (round the coin to
   * straight out beyond its place, then in over it) passes near a spot where one still to come lies (worked out once
   * for a layout).
   */
  topOf(order) {
    if (!this.tops) {
      const { disc, spots } = this.layout, R = disc.r, ring = this.pieces.filter(piece => piece.order >= 0);
      const at = spots.map(spot => [(spot.x - disc.x) / R, -(spot.y - disc.y) / R]);
      this.tops = [];
      ring.forEach(({ order: k, home, middle }) => {
        const outX = home[0] + middle[0], outY = home[1] + middle[1], len = Math.hypot(outX, outY) || 1;
        const cx = home[0] + outX / len * DRAW.out, cy = home[1] + outY / len * DRAW.out, way = [];
        for (let i = 0; i <= 24; i++) way.push(arc(at[k][0], at[k][1], cx, cy, i / 24), [mix(cx, home[0], i / 24), mix(cy, home[1], i / 24)]);
        let top = DRAW.bow + DRAW.level * (k % 2);
        for (let j = k + 1; j < spots.length; j++) {
          if (way.some(([x, y]) => Math.hypot(x - at[j][0], y - at[j][1]) < DRAW.near)) top = Math.max(top, spots[j].z + DRAW.over);
        }
        this.tops[k] = top * R;
      });
    }
    return this.tops[order];
  }

  /**
   * This frame, at `m` (screens through the process: processTransition, its values `t`), the pinned screen `off` px
   * down the screen (coming up, or scrolling away). Each of the eight, in turn, as a solid jigsaw piece moves: never
   * through another, out of its place and into it only straight toward the reader or back:
   *
   *   carve    the seams cut into the shut coin, a blade at a time (the shader; `t.carve`);
   *   open     straight out of the coin toward the reader or back (OPEN), then out from the middle, tipped a little,
   *            and over to its back, one after another, the whole turned (VIEW) so its layers show;
   *   scatter  on out to its own place (layout.spots), near or far, still showing its back, the view face on again;
   *   drawn    back in: up toward the reader, across to straight over its own place, its way bowing toward the reader,
   *            out of the far ground's colour into the light, turning face up when nearly there, and straight down into
   *            it, round the middle lying face down in its place;
   *   weld     each seam lit as it is joined, from its knob out (the shader; WELD);
   *   lock     a wave of that light, and a press with it, run out through them from the middle, sealing the seams, and
   *            round the rim.
   *
   * The middle piece opens toward the reader and turns over with the rest, to what it is, the coin's heart; it says so
   * all the while they are drawn back in round it, lying face down in its own place, and turns face up last of all, as
   * the lock starts (HEART), so its own part of the reader's words is what makes them whole. (`reduced`: no
   * turning, no flight; each is where its turn has put it.)
   */
  place({ m, off, t, words, reduced = false }) {
    const { layout } = this;
    if (!layout) return;
    const { disc, spots, tall } = layout, R = disc.r;
    const view = tall ? VIEW.tall : VIEW.wide;
    this.pivot.position.set(disc.x, -(disc.y + off), 0);
    this.pivot.rotation.set(-view.pitch * t.view, view.yaw * t.view, 0);
    const u = this.material.uniforms;
    u.uKey.value.copy(KEY.up).lerp(KEY.low, t.graze).normalize();
    // (The seams shut as the finale's wave passes them, so till then they are wholly there: WELD.)
    u.uReveal.value = reduced ? t.reveal : t.reveal > 0 ? 1 : 0;
    const front = (t.lock - WELD.from) / WELD.out;
    u.uFront.value = front;
    u.uRim.value = clamp01((t.lock - WELD.rim[0]) / (WELD.rim[1] - WELD.rim[0]));
    this.welds.forEach((at, i) => { u.uWeld.value[i] = reduced ? 0 : clamp01((m - at) / WELD.each); });
    u.uCarve.value = t.carve * CARVE.over;
    u.uWords.value = words;
    const [lock] = PROCESS_AT.lock;
    const within = (v, [from, to]) => clamp01((v - from) / (to - from));
    // Opening: how far each has gone straight out of the coin (to its depth), and how far out from the middle since.
    const opening = within(m, PROCESS_AT.open);
    const sunk = reduced ? 0 : smoother(opening / OPEN.sink), slid = reduced ? 0 : smoother((opening - OPEN.slide) / (1 - OPEN.slide));
    const left = 1 - t.scatter;
    // (Just over its neighbours' faces: where a piece coming home is level and face up before it goes down into its place.)
    const hover = this.half * 2 + R * DRAW.clear;
    this.pieces.forEach(piece => {
      const { mesh, order, home } = piece, hx = home[0] * R, hy = home[1] * R;
      const centre = order < 0;
      // Opened: out along the line from the coin's middle to the piece's own, and toward the reader or back.
      const outX = home[0] + piece.middle[0], outY = home[1] + piece.middle[1], len = Math.hypot(outX, outY) || 1;
      let x = hx + (centre ? 0 : outX / len * R * OPEN.out * slid);
      let y = hy + (centre ? 0 : outY / len * R * OPEN.out * slid);
      let z = OPEN.depth[order + 1] * R * sunk * left;
      let rx = OPEN.tip * slid * left * (outY / len), rz = 0;
      let ry = Math.PI * (reduced ? t.scatter : smoother(turned(m, Math.max(0, order))));
      let fog = 0, bump = 1;
      if (centre) {
        // (Back in its place, face down, as the eight go out to theirs; face up last: out toward the reader, over, and
        // straight back down into it.)
        const at = ([from, to]) => within(m, [lock + from, lock + to]);
        const up = reduced ? (m < lock ? 0 : 1) : smoother(at(HEART.up));
        const out = reduced ? 0 : smoother(at(HEART.lift)) * (1 - smoother(at(HEART.down)));
        ry *= 1 - up;
        z += this.lift * out;
        // (Its press is its coming down into place.)
        bump = 0;
      } else {
        rx -= OPEN.tip * (outX / len) * slid * left * .5;
        const spot = spots[order], sx = spot.x - disc.x, sy = -(spot.y - disc.y), sz = spot.z * R;
        if (t.scatter > 0) {
          // (A little further out, then to its spot's depth, then out to it.)
          const going = reduced ? 1 : within(m, PROCESS_AT.scatter);
          const apart = smoother(going / SCATTER.apart) * (reduced ? 0 : 1), deep = reduced ? t.scatter : smoother(within(going, SCATTER.deep));
          const out = reduced ? t.scatter : smoother((going - SCATTER.slide) / (1 - SCATTER.slide));
          x = mix(x + outX / len * R * SCATTER.push * apart, sx, out);
          y = mix(y + outY / len * R * SCATTER.push * apart, sy, out);
          z = mix(z, sz, deep);
          rx = mix(rx, spot.rx, out);
          rz = spot.rz * out;
        }
        // Drawn back in: up toward the reader, across to over its place (bowed toward the reader), still showing what it
        // is until it is nearly there, level and face up just over its neighbours, then straight down into its place.
        const flight = drawn(m, order), go = reduced ? (flight >= .5 ? 1 : 0) : flight;
        if (go > 0) {
          const top = this.topOf(order);
          const down = smoother(within(go, [DRAW.into[1], 1]));
          // (Round the coin, outside it, to straight out beyond its own place, then in over it.)
          const [ax, ay] = arc(sx, sy, hx + outX / len * R * DRAW.out, hy + outY / len * R * DRAW.out, smoother(within(go, DRAW.round)));
          const into = smoother(within(go, DRAW.into));
          x = mix(ax, hx, into);
          y = mix(ay, hy, into);
          z = mix(mix(sz, top, smoother(within(go, DRAW.rise))), hover, smoother(within(go, DRAW.hover))) * (1 - down);
          const level = 1 - smoother(within(go, DRAW.flat));
          rx = spot.rx * level;
          rz = spot.rz * level;
          ry = Math.PI * (1 - smoother(within(go, DRAW.turn)));
        }
        fog = clamp01((-z - R * .2) / (R * 2)) * FOG;
      }
      // The lock: a press run out from the middle with the wave, each lifted a touch toward the reader and set down as it passes.
      if (t.lock > 0) z += bump * Math.sin(Math.PI * clamp01((front - piece.far + .25) / .45)) * R * .07;
      mesh.position.set(x, y, z);
      mesh.rotation.set(rx, ry, rz, 'YXZ');
      mesh.material.uniforms.uFog.value = fog;
      mesh.material.uniforms.uTurn.value = centre && Math.cos(ry) < 0 ? -1 : 1;
    });
    // Each piece's shadow, on the wall far behind: thrown down and right of it (the light is above left), wider and
    // fainter the further it is from the wall. Only once the coin is open: shut, it casts none, as the coin itself does not.
    this.pivot.updateMatrixWorld(true);
    const wall = -WALL.depth * R, cast = smooth(t.open * 2) * (1 - smoother(t.lock));
    const at = this._at ??= new THREE.Vector3();
    this.pieces.forEach(({ mesh, shade }) => {
      mesh.getWorldPosition(at);
      const height = at.z - wall;
      shade.visible = cast > .002 && height > 0;
      if (!shade.visible) return;
      const thrown = height * WALL.throw * (1 + t.graze * .7);
      shade.position.set(at.x + thrown, at.y - thrown * 1.25, wall);
      shade.rotation.z = mesh.rotation.z;
      shade.scale.setScalar(R * (1.15 + height / R * .22));
      shade.material.opacity = cast * .34 * Math.max(.25, 1 - height / (R * 4));
    });
  }

  clear() {
    this.pieces.forEach(({ mesh, shade }) => {
      mesh.geometry.dispose();
      mesh.material.dispose();
      shade.geometry.dispose();
      shade.material.dispose();
      this.pivot.remove(mesh);
      this.shades.remove(shade);
    });
    this.pieces = [];
    this.making = null;
  }

  dispose() {
    this.clear();
    this.material.dispose();
    this.shadowMaterial.dispose();
    this.shadow.dispose();
    this.labels.dispose();
    this.seams.dispose();
  }
}
