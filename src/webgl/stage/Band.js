import { TEXTURE_CANVAS } from '../../lib/device.js';
import * as THREE from 'three';
import { SURFACE_LIGHTING } from '../hero/lighting.glsl.js';
import { isDark } from '../coinMarks.js';
import { afterLoader } from '../gpuWork.js';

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
 * At radius 1 (the stage scales it to the coin's radius). Its writing (`lines`, drawn into a strip as long as the
 * band is round) is cut into the metal, outside and in, quiet; and glows where the metal is hot: under the reader's hand,
 * and for a little while after it has gone by (`light`).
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
/**
 * The metal's heat, round the band (`light`): how wide the hand warms it (rad, a mouse's and a finger's, which hides what
 * is under it), how quickly (/s), and how it cools: a part of what is left (/s), and a little evenly (/s), so it does come
 * to nothing. `stay`: how long after a touch the place goes on warming (s), so a tap is enough. `reach`: how far past the
 * band's edges still counts as on it (px). `parts` round it.
 */
const HEAT = { wide: { mouse: .24, finger: .36 }, up: 5.5, down: .55, even: .1, stay: .35, reach: { mouse: 4, finger: 18 }, parts: 512 };
/**
 * Turned by hand: how far for a px across, held beside it (rad), how quickly a turn it is let go with dies away (/s), the fastest it
 * may be let go (rad/s); and the heat of it: spun this fast (rad/s) the whole of it glows `glow` hot.
 */
const TURN = { perPx: .0135, friction: 1.35, fastest: 11, hot: 6.5, glow: .85 };
/** The writing: the brand's face for it, about how big (px of the strip); cold, how dark its cut is and how bright its lip (0 → 1). */
const WRITING = { face: '--font-editorial', weight: 400, size: 128, deep: .9, lip: .8 };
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
      // The writing's place: round the band, and up it (0 at its foot, 1 at its top); and whether this is the outside (1)
      // or the inside (-1; their corners too, there only the strip's empty margins are read), or neither.
      const written = q.kind === 'top' || q.kind === 'foot' ? 0 : q.a > (RING.inner + RING.outer) / 2 ? 1 : -1;
      text.push(j / ROUND, Math.min(1, Math.max(0, (q.z + RING.half) / (RING.half * 2))), written);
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
uniform vec3 uColor, uShade, uHighlight, uInk, uHot, uGround;
uniform float uRoughness, uEngrave, uHole, uCut, uHeat, uLine;
uniform sampler2D uText;
/** How hot the metal is, round the band. */
uniform sampler2D uHeatRound;
uniform vec3 uFlame, uEmber, uHeart;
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
  // The writing, cut into the metal. As the ring is made it is written once round, glowing, and cools behind (uEngrave
  // 0 → 1, from the front round); after that it glows where the metal is hot (uHeatRound).
  // (Read over the whole band and then left out where there is none, never inside an if: at the edge of one, how finely
  // to read it comes out wrong, and shows as a dotted line. On the inside the other way about, so it reads there too.)
  vec2 at = vec2(vText.x * sign(vText.z), vText.y);
  float stroke = texture2D(uText, at).a, light = texture2D(uText, at, 1.8).a * .5 + texture2D(uText, at, 3.2).a * .6;
  float behind = uEngrave * 1.35 - vText.x, making = smoothstep(0.0, .035, behind) * exp(-behind * 9.0) * (1.0 - smoothstep(.96, 1.0, uEngrave)) * step(.0001, uEngrave);
  float there = step(.5, abs(vText.z)) * (1.0 - smoothstep(.4, .44, abs(vText.y - .5)));
  float hot = max(texture2D(uHeatRound, vec2(vText.x, .5)).r, making) * there;
  // Cold: a cut, in shade, the light catching the lip of it on the far side from where it falls.
  float cut = there * smoothstep(0.0, .035, behind) * step(.0001, uEngrave), lip = clamp(texture2D(uText, at + vec2(-.0005, .012)).a - stroke, 0.0, 1.0);
  color = mix(color, uShade, stroke * cut * ${WRITING.deep.toFixed(2)});
  color = mix(color, uHighlight, lip * cut * ${WRITING.lip.toFixed(2)});
  // Faint first, in the deeper colour; then the glow's own; at its hottest, white. Its light on the metal close round it,
  // no wider than a letter.
  vec3 shade = mix(mix(uEmber, uFlame, smoothstep(.12, .5, hot)), uHeart, smoothstep(.55, .95, hot));
  color = mix(color, uEmber, clamp(light * hot * hot * 1.1, 0.0, .8));
  color = mix(color, shade, clamp(stroke * smoothstep(0.0, .4, hot) * 1.25, 0.0, 1.0));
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
    this.heat = new Float32Array(HEAT.parts);
    this.heatMap = new THREE.DataTexture(new Uint8Array(HEAT.parts), HEAT.parts, 1, THREE.RedFormat);
    this.heatMap.wrapS = THREE.RepeatWrapping;
    this.heatMap.minFilter = this.heatMap.magFilter = THREE.LinearFilter;
    this.heatMap.unpackAlignment = 1;
    this.heatMap.needsUpdate = true;
    const material = () => new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: {
        uColor: { value: new THREE.Color() }, uShade: { value: new THREE.Color() }, uHighlight: { value: new THREE.Color() },
        uInk: { value: new THREE.Color() }, uRoughness: { value: .46 },
        uHole: { value: 0 }, uDepth: { value: 0 }, uEngrave: { value: 0 }, uHot: { value: new THREE.Color() }, uGround: { value: new THREE.Color() },
        uCut: { value: 0 }, uHeat: { value: 0 }, uLine: { value: 0 }, uText: { value: this.texture }, uHeatRound: { value: this.heatMap },
        uFlame: { value: new THREE.Color() }, uEmber: { value: new THREE.Color() }, uHeart: { value: new THREE.Color() },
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
    /** How far it has been turned by hand (rad), how fast it is turning (rad/s), and the hand on it: null, or where on it. */
    this.turned = 0;
    this.speed = 0;
    this.held = null;
    this.ready = false;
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
      const dark = isDark(palette.figure);
      u.uInk.value.set(dark ? '#efe6da' : '#1d1820');
      // (The brand's own: its heart the porcelain on the dark metal, on the pale no lighter than the rest, or it is lost.)
      u.uFlame.value.set(palette.glow);
      u.uEmber.value.set(palette.glowSpill);
      u.uHeart.value.set(dark ? palette.ground : palette.glow);
    });
    this.draw();
  }

  draw() {
    const g = this.canvas.getContext('2d', TEXTURE_CANVAS), { w, h } = STRIP;
    g.clearRect(0, 0, w, h);
    if (!this.lines.length) return;
    g.fillStyle = '#fff';
    g.textBaseline = 'middle';
    // One line down the middle of the band, as big as takes it round whole times, so it meets itself with no gap.
    const styles = getComputedStyle(document.documentElement), family = styles.getPropertyValue(WRITING.face).trim() || 'serif';
    const font = size => `${WRITING.weight} ${size}px ${family}`, text = this.lines.map(line => `${line}   ·   `).join('');
    g.font = font(100);
    const wide = g.measureText(text).width / 100, times = Math.max(1, Math.round(w / (wide * WRITING.size))), size = w / (wide * times);
    g.font = font(size);
    g.fillText(text.repeat(times), 0, h / 2);
    g.setTransform(1, 0, 0, 1, 0, 0);
    this.texture.needsUpdate = true;
    // (Set again once its face is in, if it was not.)
    if (this.faced) return;
    this.faced = true;
    afterLoader(() => document.fonts?.load(font(100), this.lines[0]).then(() => { if (!this.disposed) this.draw(); }).catch(() => {}), 'ring writing');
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
    // (Polished as it is made: the coin's own finish until then, so the one can stand in for the other.)
    u.uRoughness.value = .46 - .2 * depth;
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

  /**
   * Where on the band the ray meets it, as turns round its engraving (0 → 1); null if it passes it by. Its outside where
   * that faces the ray, or its inside, seen through the ring. `reach`: how far past its edges still counts (px).
   */
  touched(ray, reach) {
    const mesh = this.spin;
    mesh.updateWorldMatrix(true, false);
    const local = (this._ray ??= new THREE.Ray()).copy(ray).applyMatrix4((this._inverse ??= new THREE.Matrix4()).copy(mesh.matrixWorld).invert());
    const { origin: o, direction: d } = local, most = RING.half + reach / this.group.scale.x;
    const a = d.x * d.x + d.y * d.y, b = o.x * d.x + o.y * d.y, c = o.x * o.x + o.y * o.y - RING.outer ** 2, root = b * b - a * c;
    if (root < 0 || a < 1e-9) return null;
    for (const way of [-1, 1]) {
      const t = (-b + way * Math.sqrt(root)) / a, z = o.z + d.z * t;
      if (t > 0 && Math.abs(z) <= most) return (Math.atan2(o.y + d.y * t, o.x + d.x * t) / (Math.PI * 2) + 1) % 1;
    }
    return null;
  }

  /** Taken hold of: by the metal where `ray` meets it, or (none) beside it. */
  grab(ray) {
    const at = ray ? this.touched(ray, 4) : null;
    this.held = { at, when: performance.now() };
    this.speed = 0;
  }

  /** Dragged (px on the screen): the point held goes with the hand, as nearly as it can; or, beside it, so far a px across. */
  drag(dx, dy) {
    const { held } = this;
    if (!held) return;
    let by = dx * TURN.perPx;
    if (held.at != null) {
      // (Which way on the screen that point goes as the ring turns, and how far for a radian.)
      const a = held.at * Math.PI * 2, way = (this._way ??= new THREE.Vector3()).set(-Math.sin(a) * RING.outer, Math.cos(a) * RING.outer, 0);
      this.spin.updateWorldMatrix(true, false);
      way.applyMatrix4((this._turnOnly ??= new THREE.Matrix4()).copy(this.spin.matrixWorld).setPosition(0, 0, 0));
      const least = (this.group.scale.x * .6) ** 2;
      by = (dx * way.x - dy * way.y) / Math.max(least, way.x * way.x + way.y * way.y);
    }
    const now = performance.now(), dt = Math.max(8, now - held.when) / 1000;
    held.when = now;
    this.turned += by;
    this.speed += (THREE.MathUtils.clamp(by / dt, -TURN.fastest, TURN.fastest) - this.speed) * .35;
  }

  /** Let go: it runs on as fast as it was going (`stopped`: not at all). */
  release(stopped) {
    if (stopped || (this.held && performance.now() - this.held.when > 90)) this.speed = 0;
    this.held = null;
  }

  /**
   * The metal's heat, this frame: `ray` from the reader's pointer or `finger` on the screen (null, none), and whether the
   * writing may show just now (`ready`: the ring made, and not being shut into the coin again).
   */
  light(ray, { finger, ready }) {
    const now = performance.now() / 1000, dt = Math.min(.05, now - (this.litAt ?? now)), { heat, heatMap } = this, count = heat.length;
    this.litAt = now;
    this.ready = ready;
    // Turning: on by itself once let go; held still, not at all.
    if (this.held) { if (performance.now() - this.held.when > 60) this.speed *= Math.exp(-dt * 12); }
    else if (this.speed) {
      this.turned += this.speed * dt;
      this.speed *= Math.exp(-dt * (ready ? TURN.friction : 6));
      if (Math.abs(this.speed) < .015) this.speed = 0;
    }
    const rub = ready ? Math.min(1, Math.abs(this.speed) / TURN.hot) * TURN.glow : 0;
    const on = ready && ray ? this.touched(ray, finger ? HEAT.reach.finger : HEAT.reach.mouse) : null;
    if (on != null) { this.touch = { at: on, from: this.touch && now - this.touch.when < .1 ? this.touch.at : on, when: now, wide: finger ? HEAT.wide.finger : HEAT.wide.mouse }; }
    const touch = ready && this.touch && now - this.touch.when < HEAT.stay ? this.touch : null;
    if (!touch && !this.hot && rub < .02) return;
    // (From where the hand was to where it is, the short way, so a quick one leaves no gaps.)
    const way = touch ? ((touch.at - touch.from + 1.5) % 1) - .5 : 0;
    let most = 0;
    for (let i = 0; i < count; i++) {
      let h = heat[i];
      h = Math.max(0, h - dt * (h * (ready ? HEAT.down : 6) + HEAT.even));
      if (touch) {
        let d = ((i / count - touch.from + 1.5) % 1) - .5;
        d = way >= 0 ? (d < 0 ? d : Math.max(0, d - way)) : (d > 0 ? d : Math.min(0, d - way));
        const warm = Math.exp(-((d * Math.PI * 2 / touch.wide) ** 2) / 2);
        if (warm > h) h += (warm - h) * (1 - Math.exp(-dt * HEAT.up));
      }
      if (rub > h) h += (rub - h) * (1 - Math.exp(-dt * HEAT.up));
      heat[i] = h;
      heatMap.image.data[i] = h * 255;
      if (h > most) most = h;
    }
    this.hot = most > .003;
    if (!this.hot) { heat.fill(0); heatMap.image.data.fill(0); }
    heatMap.needsUpdate = true;
  }

  hide() {
    if (this.hot) { this.hot = false; this.heat.fill(0); this.heatMap.image.data.fill(0); this.heatMap.needsUpdate = true; }
    this.group.visible = this.core.visible = this.ready = false;
    this.held = null;
    this.speed = this.turned = 0;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.core.geometry.dispose();
    this.material.dispose();
    this.coreMaterial.dispose();
    this.texture.dispose();
    this.heatMap.dispose();
    this.disposed = true;
  }
}
