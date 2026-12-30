import * as THREE from 'three';
import { ROPE_FRAGMENT } from '../hero/Props.js';
import { reducedMotion } from '../../brand/motion.js';
import { clamp } from '../../lib/math.js';

/**
 * The tightrope's two knots: at each post (Work.css .work__tools::before, ::after) the rope's end is tied off with a
 * clove hitch — two turns round the post, a third crossing back up over the front of them (the hitch's X), and the end
 * hanging down the far side, frayed — in the rope's own make (its three strands, their twist, its cel light and ink
 * outline: ROPE_FRAGMENT), so the knot is the rope and not a picture of one.
 *
 * Tying, once the tightrope has gathered across the copy: the end is thrown round the post as a big loose loop, which
 * winds on in turns as it closes in, cinches tight (a squeeze, and it settles), and the end flicks out and swings
 * still. The right post's a beat after the left's. Leaving, it lets go quickly. Under reduced motion it is simply tied.
 *
 * Built in screen px about the post, y up (the stage's ui scene), the rope's line at y 0; the span runs off toward +x at
 * the left post (`side` 1) and -x at the right (-1). Rebuilt on the CPU only while tying or letting go.
 */
const KNOT = {
  segments: 240,   // rings along the knot
  radial: 12,      // points round each ring
  raw: 900,        // samples of the path before it is spaced evenly along its length
  post: 1.5,       // the post's half width (px: Work.css, a 3px pole)
  thick: 1.4,      // the knot's rope this much thicker than the tightrope's (eased up to it along the lead-in)
  tie: 1.6,        // s to tie
  untie: .4,       // s to let go
  lag: .3,         // s the right knot starts after the left
};

const smooth = t => { const x = clamp(t, 0, 1); return x * x * (3 - 2 * x); };
const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

const KNOT_VERTEX = /* glsl */ `
uniform float uOutline;
attribute float aAlong, aS, aHair;
attribute vec2 aRoll;
varying float vAlong, vS, vHair;
varying vec2 vRoll;
varying vec3 vNormal, vLocal;
void main() {
  vAlong = aAlong; vS = aS; vHair = aHair; vRoll = aRoll;
  vec3 p = position + normal * uOutline;
  vLocal = p;
  vNormal = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}
`;

// Behind the post, the post hides it (the post is the page's own, under the canvas: so the canvas leaves it out).
const BEHIND_POST = `  if (vAlong > uReveal) discard;\n  if (vLocal.z < -.3 && abs(vLocal.x) < ${KNOT.post.toFixed(1)}) discard;`;

const KNOT_FRAGMENT = ROPE_FRAGMENT
  .replace('varying vec3 vNormal;', 'varying vec3 vNormal, vLocal;')
  .replace('  if (vAlong > uReveal) discard;', BEHIND_POST);

const OUTLINE_FRAGMENT = /* glsl */ `
uniform vec3 uInk;
uniform float uReveal;
varying float vAlong;
varying vec3 vLocal;
void main() {
${BEHIND_POST}
  gl_FragColor = vec4(uInk, 1.0);
  #include <colorspace_fragment>
}
`;

/**
 * Where the knot runs, tied as far as `k` (0 loose and thrown → 1 tied and still), for the rope's radius `rp` (px) and
 * `side`: KNOT.raw + 1 points evenly along it, [x, y, z] (px) one after another into `out`. The pieces: in along the
 * rope's line to the post, in front of it; two turns down round it; round behind and up across the front of them,
 * wider, over them; and the end, hanging down the far side.
 *
 * (Nothing is made here but numbers: this runs every frame the knots tie, and a small array and a function for each of
 * its points came to some hundred megabytes for one knotting, which Safari holds on to. An iPhone short of memory
 * throws the page away, or leaves its canvases empty.)
 */
const ENDS = [.08, .42, .14, .16, .2];   // each piece's share of it
const WHOLE = ENDS.reduce((sum, share) => sum + share, 0);
export function knotPath(k, rp, side, out) {
  // Loose to tight: thrown wide and open, closing in, a squeeze as it cinches, then settled.
  const cinch = smooth((k - .32) / .46);
  const squeeze = 1 - .14 * Math.sin(Math.PI * cinch);
  const loose = 1 + 2.4 * (1 - cinch) ** 1.5;
  const a = (KNOT.post + rp * 1.02) * loose * squeeze;          // the turns' radius round the post's axis
  const outer = (KNOT.post + rp * 2.9) * loose * squeeze;      // the crossing turn's, over them
  const pitch = rp * 2.15 * (1 + .9 * (1 - cinch));            // down the post, a turn
  const lead = rp * 5;
  // The end swings down to rest: flung out, then a damped swing (on the knot's own clock, so it plays as it ties).
  const settle = clamp((k - .7) / .3, 0, 1);
  const swing = (1 - smooth((k - .55) / .2)) * 1.25 + .28 * Math.exp(-4.5 * settle) * Math.cos(11 * settle) * (settle > 0 ? 1 : 0);
  const tail = rp * 8 + 4, dx = -side * Math.sin(swing), dy = -Math.cos(swing);
  const W = 4 * Math.PI;                                       // the two turns
  const N = KNOT.raw;
  for (let i = 0, o = 0; i <= N; i++, o += 3) {
    let at = i / N * WHOLE, piece = 0;
    while (piece < 4 && at > ENDS[piece]) at -= ENDS[piece++];
    const t = at / ENDS[piece];
    if (piece === 0) {
      // In, along the line, coming forward of the post to pass in front of it.
      out[o] = side * lead * (1 - t); out[o + 1] = 0; out[o + 2] = a * smooth(t);
      continue;
    }
    // Round the post: angle `f` from the front (0), toward the far side first; on radius `r`, `y` down.
    let f, r, y;
    // Two turns, down the post.
    if (piece === 1) { f = t * W; r = a; y = -pitch * 2 * t; }
    // Round the back, a little lower, and out to the crossing turn's radius.
    else if (piece === 2) { f = W + t * 1.5 * Math.PI; r = a + (outer - a) * smooth(t); y = -pitch * (2 + .3 * smooth(t)); }
    // Up across the front of the turns, over them: the hitch's X. Ends on the far side, at the top.
    else if (piece === 3) { f = W + 1.5 * Math.PI + t * Math.PI; r = outer; y = -pitch * 2.3 * (1 - smooth(t)) - pitch * .15 * smooth(t); }
    // The end, hanging down the far side, swinging out from it.
    else { f = W + 2.5 * Math.PI; r = outer; y = -pitch * .15; }
    let x = -side * r * Math.sin(f), z = r * Math.cos(f);
    if (piece === 4) {
      // Leaves the turn going back round the post, then falls.
      const bend = 1 - (1 - t) ** 2;
      x += dx * tail * t * bend + -side * rp * .6 * t;
      y += dy * tail * t * bend - rp * .8 * t;
      z -= rp * 1.6 * Math.sin(Math.PI * Math.min(1, t * 1.6)) * (1 - t);
    }
    out[o] = x; out[o + 1] = y; out[o + 2] = z;
  }
  return out;
}

/** What a knot is worked out in, used over again: the path, how far along it each point is, and its middle line. */
const PATH = new Float64Array((KNOT.raw + 1) * 3), LENGTHS = new Float64Array(KNOT.raw + 1);
const CENTRES = Array.from({ length: KNOT.segments + 1 }, () => new THREE.Vector3());

export default class RopeKnots {
  /**
   * `look`: the rope's own uniforms (its colours, twist, radius, grooves); `radius`: the rope's crown radius in its
   * model's units (Props ropeRadius), whose aRoll the light reads.
   */
  constructor(look, radius, ink) {
    this.radius = radius;
    this.scale = 1;
    this.group = new THREE.Group();
    this.group.visible = false;
    this.knots = [1, -1].map((side, i) => {
      const geometry = this.makeGeometry();
      const uniforms = { ...look, uReveal: { value: 0 }, uOutline: { value: 0 } };
      const body = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
        vertexShader: KNOT_VERTEX, fragmentShader: KNOT_FRAGMENT, side: THREE.DoubleSide, uniforms,
      }));
      const outline = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
        vertexShader: KNOT_VERTEX, fragmentShader: OUTLINE_FRAGMENT, side: THREE.BackSide,
        uniforms: { uReveal: uniforms.uReveal, uOutline: { value: 0 }, uInk: { value: new THREE.Color(ink) } },
      }));
      const group = new THREE.Group();
      group.add(outline, body);
      group.traverse(object => { object.frustumCulled = false; });
      this.group.add(group);
      return { side, group, geometry, body, outline, uniforms, k: 0, drawn: -1, delay: i * KNOT.lag };
    });
    this.last = 0;
  }

  makeGeometry() {
    const { segments: N, radial: M } = KNOT;
    const count = (N + 1) * M + 1;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(count * 3), 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(count * 3), 3));
    geometry.setAttribute('aAlong', new THREE.Float32BufferAttribute(new Float32Array(count), 1));
    geometry.setAttribute('aS', new THREE.Float32BufferAttribute(new Float32Array(count), 1));
    geometry.setAttribute('aRoll', new THREE.Float32BufferAttribute(new Float32Array(count * 2), 2));
    geometry.setAttribute('aHair', new THREE.Float32BufferAttribute(new Float32Array(count), 1));
    const index = [];
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) {
      const a = i * M + j, b = i * M + (j + 1) % M, c = (i + 1) * M + j, d = (i + 1) * M + (j + 1) % M;
      // Facing out (the ring runs round the rope's way, B = T x N): the outline is drawn from the backs.
      index.push(a, b, c, b, d, c);
    }
    // The frayed end closed to a point.
    const tip = (N + 1) * M;
    for (let j = 0; j < M; j++) index.push(N * M + j, N * M + (j + 1) % M, tip);
    geometry.setIndex(index);
    return geometry;
  }

  /** Px per unit of the rope's model (RopeScrollbar's uScale), and the outline's width in px. */
  setScale(scale, outline) {
    if (scale === this.scale && outline === this.outlinePx) return;
    this.scale = scale;
    this.outlinePx = outline;
    for (const knot of this.knots) { knot.outline.material.uniforms.uOutline.value = outline; knot.drawn = -1; }
  }

  /** The posts: where the rope's ends are on the screen (the ui scene's px, y up). */
  place(x0, x1, y) {
    this.knots[0].group.position.set(x0, y, 0);
    this.knots[1].group.position.set(x1, y, 0);
  }

  /**
   * Tie (`on`) or let go. Returns whether the knots are still moving. Hidden altogether with `shown` false (the
   * tightrope is not across the copy).
   */
  step(on, shown) {
    const now = performance.now();
    const dt = this.last ? Math.min(.05, (now - this.last) / 1000) : 0;
    this.last = now;
    let moving = false;
    for (const knot of this.knots) {
      const from = knot.k;
      if (reducedMotion) knot.k = on ? 1 : 0;
      else if (on) {
        // Each waits its beat, then ties at its own pace.
        knot.wait = (knot.wait ?? knot.delay) - dt;
        if (knot.wait <= 0) knot.k = Math.min(1, knot.k + dt / KNOT.tie);
      } else {
        knot.wait = knot.delay;
        knot.k = Math.max(0, knot.k - dt / KNOT.untie);
      }
      if (knot.k !== from) moving = true;
      if (on && knot.k < 1) moving = true;
      knot.group.visible = shown && knot.k > 0;
      if (knot.group.visible && knot.k !== knot.drawn) this.build(knot);
    }
    this.group.visible = shown && this.knots.some(knot => knot.k > 0);
    return moving;
  }

  /** The knot's tube along its path as tied as `knot.k`: three strands twisting, as the rope's are. */
  build(knot) {
    knot.drawn = knot.k;
    const { segments: N, radial: M, raw } = KNOT;
    const scale = this.scale, R = this.radius, rp = R * scale * KNOT.thick;
    const twist = knot.body.material.uniforms.uTwist?.value ?? 0;
    // The path, then spaced evenly along its length.
    const pts = knotPath(knot.k, rp, knot.side, PATH), lengths = LENGTHS, centres = CENTRES;
    for (let i = 1, o = 3; i <= raw; i++, o += 3) {
      const x = pts[o] - pts[o - 3], y = pts[o + 1] - pts[o - 2], z = pts[o + 2] - pts[o - 1];
      lengths[i] = lengths[i - 1] + Math.sqrt(x * x + y * y + z * z);
    }
    const total = lengths[raw];
    for (let i = 0, j = 0; i <= N; i++) {
      const want = total * i / N;
      while (j < raw - 1 && lengths[j + 1] < want) j++;
      const f = (want - lengths[j]) / Math.max(1e-6, lengths[j + 1] - lengths[j]), o = j * 3;
      centres[i].set(pts[o] + (pts[o + 3] - pts[o]) * f, pts[o + 1] + (pts[o + 4] - pts[o + 1]) * f, pts[o + 2] + (pts[o + 5] - pts[o + 2]) * f);
    }
    // Frames carried along it without turning about it (so the strands twist only as the rope does).
    const T = new THREE.Vector3(), Np = new THREE.Vector3(), B = new THREE.Vector3(), radial = new THREE.Vector3();
    const position = knot.geometry.getAttribute('position'), normal = knot.geometry.getAttribute('normal');
    const along = knot.geometry.getAttribute('aAlong'), sAttr = knot.geometry.getAttribute('aS');
    const roll = knot.geometry.getAttribute('aRoll'), hair = knot.geometry.getAttribute('aHair');
    const frayFrom = .955;
    let first = true;
    for (let i = 0; i <= N; i++) {
      const prev = centres[Math.max(0, i - 1)], next = centres[Math.min(N, i + 1)];
      T.subVectors(next, prev).normalize();
      if (first) {
        Np.set(0, 1, 0);
        if (Math.abs(Np.dot(T)) > .9) Np.set(0, 0, 1);
        first = false;
      }
      Np.addScaledVector(T, -Np.dot(T)).normalize();
      B.crossVectors(T, Np);
      const s = total * i / N / scale;   // along it in the model's units, for the strands' twist
      const t = i / N;
      const fray = smooth((t - frayFrom) / (1 - frayFrom));
      // From the tightrope's own thickness where it comes in, up to the knot's.
      const grow = 1 + (KNOT.thick - 1) * smooth(t / .08);
      for (let j = 0; j < M; j++) {
        const phi = j / M * Math.PI * 2;
        // Three strands: crowns at the rope's radius, the grooves between them down near its groove depth.
        const lobe = Math.sqrt(.5 + .5 * Math.cos(3 * (phi - twist * s)));
        let r = R * grow * (.6 + .4 * lobe);
        // The end frays: the strands come apart and splay.
        r *= 1 + fray * (.08 + .32 * hash(i, j));
        radial.copy(Np).multiplyScalar(Math.cos(phi)).addScaledVector(B, Math.sin(phi));
        const v = i * M + j;
        position.setXYZ(v, centres[i].x + radial.x * r * scale, centres[i].y + radial.y * r * scale, centres[i].z + radial.z * r * scale);
        normal.setXYZ(v, radial.x, radial.y, radial.z);
        along.setX(v, t);
        sAttr.setX(v, s);
        roll.setXY(v, r / grow * Math.cos(phi), r / grow * Math.sin(phi));
        hair.setX(v, fray > .55 ? 1 : 0);
      }
    }
    // The tip, past the last ring.
    const tip = (N + 1) * M, end = centres[N];
    position.setXYZ(tip, end.x + T.x * rp * .5, end.y + T.y * rp * .5, end.z + T.z * rp * .5);
    normal.setXYZ(tip, T.x, T.y, T.z);
    along.setX(tip, 1); sAttr.setX(tip, total / scale); roll.setXY(tip, 0, 0); hair.setX(tip, 1);
    for (const attribute of [position, normal, along, sAttr, roll, hair]) attribute.needsUpdate = true;
    // Shown along it from the rope's end as it is thrown, all of it once it is round the post.
    knot.uniforms.uReveal.value = smooth(knot.k / .55) * 1.001;
  }

  dispose() {
    for (const knot of this.knots) {
      knot.geometry.dispose();
      knot.body.material.dispose();
      knot.outline.material.dispose();
    }
    this.group.parent?.remove(this.group);
  }
}
