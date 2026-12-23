import * as THREE from 'three';
import { SURFACE_LIGHTING } from '../hero/lighting.glsl.js';
import { isDark } from '../coinMarks.js';

/**
 * The coin as a ring: a wristband, engraved, threaded through the band of words under the process (components/about,
 * the about's last part; moreTransition has the choreography). It is the coin itself: one mesh that is the coin (a
 * plain disc, as big and as thick: once the coin's mark has gone, the stage swaps one for the other face on, and they
 * cannot be told apart) with its middle (`CORE` of the way out) a mesh of its own, lying flush in it. The blade runs
 * round between the two (`cut`), and the middle comes out, a coin of its own (placeCore). What is left goes into the
 * ring in two moves: `hole` 0 → 1, its hole growing out to the rim, a flat ring face on; then `depth` 0 → 1, the rim
 * deepening into a band. Then the engraving is written round it (`engrave`).
 *
 * All three shapes are the same sweep round the axis (z, the coin's) of a closed outline (across: out from the axis;
 * along: z), with the same points, so each goes into the next point for point (the vertex shader mixes them):
 *
 *   coin   out to `outer`, its middle cut out (`inner`), `half` thick either side, its rim's corners rounded `corner`
 *          and the cut's left square (`cut`), so nothing shows where the blade has still to go
 *   flat   the coin punched out: a flat ring as thick as it was
 *   ring   a band from `inner` out to `outer`, `half` wide either side, its corners rounded `corner`
 *
 * At radius 1 (the stage scales it to the coin's radius). The engraving is on the outside of the band, all the way
 * round: lines of monospaced type (`lines`), drawn into a strip as long as the band is round.
 */
const CORE = .5;
const COIN = { inner: CORE, outer: 1, half: .1257, corner: .026, cut: .001 };
const FLAT = { inner: .955, outer: 1.04, half: .1, corner: .03 };
const RING = { inner: .955, outer: 1.04, half: .21, corner: .03 };
/**
 * The middle: in the coin (a hair wider than its hole and behind its face, so no light shows between them), and out of
 * it, its edge rounded.
 */
const CORE_IN = { inner: 0, outer: CORE + .003, half: .1252, corner: .001 };
const CORE_OUT = { inner: 0, outer: CORE - .02, half: .1, corner: .035 };
/** Points round the axis, and along each straight side and each corner of the outline. */
const ROUND = 220, SIDE = 6, CORNER = 6;
/** The engraving's strip (px): as long as the band is round for its width (2π · 1.04 : 0.42). */
const STRIP = { w: 4096, h: 264 };

/** The outline, for a shape: points (across, along) and which way out of the solid each faces, in order round it. */
function outline({ inner, outer, half, corner, cut = corner }) {
  const points = [];
  const rIn = Math.min(cut, inner), rOut = corner;
  const arc = (cx, cz, r, from) => {
    for (let k = 1; k <= CORNER; k++) {
      const a = from + k / CORNER * Math.PI / 2;
      points.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r, 'corner']);
    }
  };
  const side = (a0, z0, a1, z1, kind) => {
    for (let k = 0; k < SIDE; k++) points.push([a0 + (a1 - a0) * k / SIDE, z0 + (z1 - z0) * k / SIDE, kind]);
  };
  // Round it anticlockwise (across as x, along as y): up the outside, in across the top, down the inside, out across
  // the foot. Each straight side, then the corner after it.
  side(outer, -half + rOut, outer, half - rOut, 'outside');
  arc(outer - rOut, half - rOut, rOut, 0);
  side(outer - rOut, half, inner + rIn, half, 'top');
  arc(inner + rIn, half - rIn, rIn, Math.PI / 2);
  side(inner, half - rIn, inner, -half + rIn, 'inside');
  arc(inner + rIn, -half + rIn, rIn, Math.PI);
  side(inner + rIn, -half, outer - rOut, -half, 'foot');
  arc(outer - rOut, -half + rOut, rOut, Math.PI * 1.5);
  // Which way out each point faces: square to the outline there (anticlockwise, so out is (dz, -da)).
  return points.map((point, i) => {
    const before = points[(i - 1 + points.length) % points.length], after = points[(i + 1) % points.length];
    let da = after[0] - before[0], dz = after[1] - before[1];
    // (Where the outline folds back on itself, at the coin's axis, square to the side it is on.)
    if (Math.hypot(da, dz) < 1e-6) { da = 0; dz = -1; }
    const length = Math.hypot(da, dz);
    return { a: point[0], z: point[1], na: dz / length, nz: -da / length, kind: point[2] };
  });
}

/** The three shapes, swept round the axis: the ring's, or the middle's (which has only two). */
function geometry(from = COIN, through = FLAT, to = RING) {
  const coin = outline(from), flat = outline(through), ring = outline(to), count = coin.length;
  const positions = [], normals = [], flatPositions = [], flatNormals = [], ringPositions = [], ringNormals = [], text = [], index = [];
  for (let j = 0; j <= ROUND; j++) {
    const theta = j / ROUND * Math.PI * 2, c = Math.cos(theta), s = Math.sin(theta);
    for (let i = 0; i < count; i++) {
      const p = coin[i], f = flat[i], q = ring[i];
      positions.push(p.a * c, p.a * s, p.z);
      normals.push(p.na * c, p.na * s, p.nz);
      flatPositions.push(f.a * c, f.a * s, f.z);
      flatNormals.push(f.na * c, f.na * s, f.nz);
      ringPositions.push(q.a * c, q.a * s, q.z);
      ringNormals.push(q.na * c, q.na * s, q.nz);
      // The engraving's place: round the band, and up the outside of it (0 at its foot, 1 at its top); and whether
      // this is the outside at all (its corners too, there only the strip's empty margins are read).
      const outside = q.kind === 'outside' || (q.kind === 'corner' && q.a > (RING.inner + RING.outer) / 2);
      text.push(j / ROUND, Math.min(1, Math.max(0, (q.z + RING.half) / (RING.half * 2))), outside ? 1 : 0);
    }
  }
  for (let j = 0; j < ROUND; j++) {
    for (let i = 0; i < count; i++) {
      const a = j * count + i, b = j * count + (i + 1) % count, c = (j + 1) * count + i, d = (j + 1) * count + (i + 1) % count;
      // (Facing out: round the axis, then along the outline.)
      index.push(a, c, b, b, c, d);
    }
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  shape.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  shape.setAttribute('aFlat', new THREE.Float32BufferAttribute(flatPositions, 3));
  shape.setAttribute('aFlatNormal', new THREE.Float32BufferAttribute(flatNormals, 3));
  shape.setAttribute('aRing', new THREE.Float32BufferAttribute(ringPositions, 3));
  shape.setAttribute('aRingNormal', new THREE.Float32BufferAttribute(ringNormals, 3));
  shape.setAttribute('aText', new THREE.Float32BufferAttribute(text, 3));
  shape.setIndex(index);
  return shape;
}

const VERTEX = /* glsl */ `
attribute vec3 aFlat, aFlatNormal, aRing, aRingNormal, aText;
uniform float uHole, uDepth;
varying vec3 vView, vNormal, vText, vFace, vFlush;
varying float vDepth;
void main() {
  vFlush = normalize(normalMatrix * vec3(0.0, 0.0, 1.0));
  // (Where it was on the coin's face: the cut stays on the metal it was made in.)
  vFace = vec3(position.xy, step(.5, normal.z));
  vec3 p = mix(mix(position, aFlat, uHole), aRing, uDepth);
  vNormal = normalize(normalMatrix * normalize(mix(mix(normal, aFlatNormal, uHole), aRingNormal, uDepth)));
  vec4 world = modelMatrix * vec4(p, 1.0);
  vDepth = world.z;
  vec4 view = viewMatrix * world;
  vView = view.xyz;
  vText = aText;
  gl_Position = projectionMatrix * view;
}
`;

const FRAGMENT = /* glsl */ `
uniform vec3 uColor, uShade, uHighlight, uInk, uGold, uHot, uGround;
uniform float uRoughness, uEngrave, uHole, uCut, uHeat, uLine;
uniform sampler2D uText;
/**
 * The band of words on the page as it is just now (css px: its top and foot down the screen, its left and right
 * across), and the screen's height and pixel ratio.
 */
uniform vec4 uBand, uBandX;
uniform vec2 uView;
varying vec3 vView, vNormal, vText, vFace, vFlush;
varying float vDepth;
${SURFACE_LIGHTING}
void main() {
  float seam = abs(length(vFace.xy) - ${CORE.toFixed(3)}), past = uCut * 1.08 - fract(atan(vFace.x, vFace.y) / 6.2831853);
  // (Where the blade has still to go, the cut's edges lie flush in the face: nothing shows of it.)
  float flush = step(past, 0.0) * step(uHole, .0001) * step(seam, .012);
  vec3 color = shadeSurface(vView, normalize(mix(vNormal, vFlush, flush)));
  // The engraving, written round the outside of the band (uEngrave 0 → 1, from the front round), as if it were being
  // cut: what is just cut glows the monogram's gold, cooling to the ink behind the cut.
  float written = uEngrave * 1.08 - vText.x, cut = smoothstep(0.0, .012, written);
  float ink = texture2D(uText, vText.xy).a * step(.5, vText.z) * cut;
  vec3 engraved = mix(uInk, uGold, exp(-max(written, 0.0) * 14.0) * (1.0 - smoothstep(.85, 1.0, uEngrave)));
  color = mix(color, engraved, ink * .94);
  // The cut (uCut 0 → 1), once round from the top, by the blade that cut the puzzle (PuzzleBoard): a spark where it is,
  // in the accent, white at its heart; behind it the line it has cut, lit, and cooling once it is done (uHeat).
  float line = 1.0 - smoothstep(.007, .016, seam), glow = exp(-seam * seam / .0022);
  float near = fract(past + .5) - .5, blade = exp(-near * near / .0009) * smoothstep(0.0, .03, uCut) * (1.0 - smoothstep(.96, 1.0, uCut));
  float lit = smoothstep(0.0, .012, past) * uHeat * step(.0001, uCut), on = mix(1.0, vFace.z, step(.02, seam));
  color = mix(color, uHot, clamp((glow * 1.6 + line) * blade + (glow * .5 + line) * lit * (.7 + .3 * exp(-max(past, 0.0) / .3)), 0.0, 1.0) * on);
  color += vec3(1.0) * line * blade * .8;
  // (The middle, wound down to a line: the band's own accent, flat, as the page has it.)
  color = mix(color, uHot, uLine);
  // Threaded through the band of words: what of it is behind the page (behind its middle), where the band is, is
  // seen only faintly through it.
  float down = uView.x - gl_FragCoord.y / uView.y, across = gl_FragCoord.x / uView.y;
  float under = step(vDepth, 0.0) * step(uBand.x, down) * step(down, uBand.y) * step(uBandX.x, across) * step(across, uBandX.y);
  gl_FragColor = vec4(color, mix(1.0, .12, under));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export class Band {
  constructor(scene) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = STRIP.w;
    this.canvas.height = STRIP.h;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.wrapS = THREE.RepeatWrapping;
    this.texture.anisotropy = 8;
    const material = () => new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: {
        uColor: { value: new THREE.Color() }, uShade: { value: new THREE.Color() }, uHighlight: { value: new THREE.Color() },
        uInk: { value: new THREE.Color() }, uGold: { value: new THREE.Color('#d9b06a') }, uRoughness: { value: .46 },
        uHole: { value: 0 }, uDepth: { value: 0 }, uEngrave: { value: 0 }, uHot: { value: new THREE.Color() }, uGround: { value: new THREE.Color() },
        uCut: { value: 0 }, uHeat: { value: 0 }, uLine: { value: 0 }, uText: { value: this.texture },
        uBand: { value: new THREE.Vector4(-1, -1, 0, 0) }, uBandX: { value: new THREE.Vector4(-1, -1, 0, 0) }, uView: { value: new THREE.Vector2(1, 1) },
      },
      transparent: true,
    });
    this.material = material();
    this.coreMaterial = material();
    this.group = new THREE.Group();
    this.spin = new THREE.Group();
    this.mesh = new THREE.Mesh(geometry(), this.material);
    this.mesh.frustumCulled = false;
    this.spin.add(this.mesh);
    this.group.add(this.spin);
    this.group.visible = false;
    this.core = new THREE.Mesh(geometry(CORE_IN, CORE_OUT, CORE_OUT), this.coreMaterial);
    this.core.frustumCulled = false;
    this.core.visible = false;
    // (Before the ring, which is seen through where it goes behind the band.)
    this.core.renderOrder = -1;
    scene.add(this.group, this.core);
    this.lines = [];
  }

  /** What is engraved round it: lines of type, each said over until it is all the way round. */
  engrave(lines) {
    this.lines = lines;
    this.draw();
  }

  /** The scheme changed: the coin's own colours, and the engraving in the ink that shows on them. */
  paint(palette) {
    [this.material, this.coreMaterial].forEach(({ uniforms: u }) => {
      u.uColor.value.set(palette.figure);
      u.uShade.value.set(palette.figureShade);
      u.uHighlight.value.set(palette.figureHighlight);
      u.uHot.value.set(palette.accent);
      u.uGround.value.set(palette.ground);
      u.uInk.value.set(isDark(palette.figure) ? '#efe6da' : '#1d1820');
    });
    this.draw();
  }

  draw() {
    const g = this.canvas.getContext('2d'), { w, h } = STRIP;
    g.clearRect(0, 0, w, h);
    if (!this.lines.length) return;
    g.fillStyle = '#fff';
    g.textBaseline = 'middle';
    const size = 62, gap = 1.22, rows = this.lines.length, top = h / 2 - (rows - 1) * size * gap / 2;
    g.font = `500 ${size}px "Cascadia Mono", "JetBrains Mono", "SF Mono", Menlo, Consolas, monospace`;
    this.lines.forEach((line, n) => {
      const text = `${line}   `, wide = g.measureText(text).width, times = Math.max(1, Math.round(w / wide));
      // (Spread to fit the strip exactly, so it meets itself round the back with no seam.)
      const spread = (w - wide * times) / (text.length * times);
      g.letterSpacing = `${spread.toFixed(2)}px`;
      g.fillText(text.repeat(times), 0, top + n * size * gap);
    });
    g.letterSpacing = '0px';
    this.texture.needsUpdate = true;
  }

  /**
   * This frame: at (x, y) on the screen (px), of radius r, turned `quaternion` and spun `spin` (rad) round its own
   * axis; the blade `cut` of the way round its middle, and the cut's `heat`; punched out `hole` and deepened `depth` of the way (0 → 1 each), its engraving written `engrave` of the way
   * round; `band` the band of words on the screen as it is just now (css px: top, bottom, left, right; none, nothing
   * of it threaded), `viewH` the screen's height and `dpr` its pixel ratio.
   */
  place({ x, y, r, quaternion, spin, cut, heat, hole, depth, engrave, band, viewH, dpr }) {
    this.group.visible = true;
    this.group.position.set(x, -y, 0);
    this.group.scale.setScalar(r);
    this.group.quaternion.copy(quaternion);
    this.spin.rotation.set(0, 0, spin);
    const u = this.material.uniforms;
    u.uCut.value = cut;
    u.uHeat.value = heat;
    u.uHole.value = hole;
    u.uDepth.value = depth;
    u.uEngrave.value = engrave;
    u.uBand.value.set(band ? band.top : -1, band ? band.bottom : -1, 0, 0);
    u.uBandX.value.set(band ? band.left : -1, band ? band.right : -1, 0, 0);
    u.uView.value.set(viewH, dpr);
  }

  /**
   * The middle cut out of it, this frame (moreTransition `core`; null: none of it), at (x, y) on the screen, the ring's
   * radius `r`: `out` toward the reader (of r), `spun` round the upright and `fallen` flat (rad), its edge rounding as
   * the hole it came from opens (`hole`), and as it becomes a `line`, worn down to the thread's thickness (`thin`, px).
   */
  placeCore(core, { x, y, r, cut, heat, hole, thin }) {
    this.core.visible = Boolean(core);
    if (!core) return;
    const u = this.coreMaterial.uniforms, worn = (to, amount) => r * (1 + (to - 1) * amount);
    this.core.position.set(x, -y, core.out * r);
    this.core.rotation.set(core.fallen, core.spun, 0, 'YXZ');
    // (Along the eye's way too: seen a little from above or below, it is still only a line.)
    this.core.scale.set(r, worn(.02, core.line), worn(thin / (r * CORE_OUT.half * 2), core.line));
    u.uCut.value = cut;
    u.uHeat.value = heat;
    u.uHole.value = Math.min(1, hole * 4);
    u.uLine.value = core.line;
  }

  hide() { this.group.visible = false; this.core.visible = false; }

  dispose() {
    this.mesh.geometry.dispose();
    this.core.geometry.dispose();
    this.material.dispose();
    this.coreMaterial.dispose();
    this.texture.dispose();
  }
}
