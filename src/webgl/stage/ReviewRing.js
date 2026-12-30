import { TEXTURE_CANVAS } from '../../lib/device.js';
import * as THREE from 'three';
import { reducedMotion } from '../../brand/motion.js';
import { WEAR } from '../wear.glsl.js';

/**
 * The ring of glass round the coin on the about's card: what clients said of
 * him (the page's only reviews), each on a pane of glass curved round the coin
 * as a band round a head is, the coin sitting inside it, the ring seen from a
 * little above and leaning and set low enough that the panes in front stand clear
 * under the coin. Left alone it turns slowly by itself, so every review comes
 * round in time; the reader can turn it by dragging it too (grab, drag,
 * release: it runs on a little and eases back into its slow turn, the way it
 * was flung), and it slows to a stop while the pointer is on it, to read.
 *
 * Drawn with the coin (DotStage's coinScene), sharing its depth: the panes at the
 * back pass behind it, so the coin sits inside the ring.
 *
 * In the stage's world: x across, y up, a pixel a unit, z toward the eye.
 */
export const RING = {
  /** The ring's radius (of the coin's), how far it is seen from above (rad), its lean (rad: its right side up). */
  radius: 2.5, tilt: .2, lean: -.09,
  /** Turned by hand: how quickly a turn it is let go with dies away (/s), and the fastest it may be let go (rad/s). */
  friction: 3.2, fastest: 6,
  /**
   * Left alone, its own slow turn (rad/s: a turn in a little over a minute), eased into over about `ease` s (/s);
   * the pointer resting on it eases it to a stop, to read, and back into its turn when the pointer leaves.
   */
  drift: .09, ease: 1.1,
  /** How far clear below the coin the panes at the front keep (px). */
  gap: 10,
  /** A pane: its width (px), its corners; how far apart round the ring (of their widths). */
  pane: 222, corner: 16, apart: 1.06,
  /**
   * Opening and closing (`open` 0 → 1, from DotStage: as the coin lands on the card, and as it leaves): each pane
   * is worn into being, as the hero's rope and hat are worn away (webgl/wear.glsl): a torn edge runs across it, burning in the
   * accent, loose flecks just ahead of it, one pane after another round the ring (each starting `stagger` of
   * the way after the one before, in all); the ring itself holds still. Closing is the same, backwards: worn away
   * again, pane by pane.
   */
  stagger: .55,
  /** The coin's radius (px) the panes are drawn at full size for, and the least they shrink to round a smaller one. */
  fullAt: 140, least: .74,
  /**
   * The fewest panes round the ring. Round a smaller coin (or on a narrow screen) the ring keeps to its `radius`
   * and fewer panes go round it, so it never grows past the coin it is round; the reviews that are not on one are
   * written onto a pane as it passes round the back, so every one still comes round in time.
   */
  fewest: 5,
  /** The least room kept between the ring's sides and the screen's edges (px), when the page has not said its room. */
  edge: 14,
  /** The texture's pixels to a pane's. */
  sharp: 3,
};

const VERTEX = /* glsl */ `
varying vec2 vUv;
varying vec3 vWorld;
varying vec3 vNormal;
void main() {
  vUv = uv;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const FRAGMENT = /* glsl */ `
uniform sampler2D uMap;
uniform float uReveal, uSeed;
uniform vec3 uBurn;
uniform float uHasMap, uCorner, uOpacity, uFace, uDpr;
uniform vec2 uSize;
uniform vec3 uTop, uFoot, uEdge, uShade;
uniform float uGlass;
varying vec2 vUv;
varying vec3 vWorld;
varying vec3 vNormal;

${WEAR}
float box(vec2 p, vec2 extent, float r) {
  vec2 q = abs(p) - (extent - r);
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

void main() {
  vec2 p = (vUv - .5) * uSize;
  float d = box(p, uSize * .5, uCorner);
  float aa = max(fwidth(d), .5);
  float inside = 1.0 - smoothstep(-aa, aa, d);
  if (inside <= .001) discard;
  // Worn into being: there where the cut has passed, a burning edge at it, and flecks loose just ahead of it.
  float worn, burn, loose;
  wear(p, vUv.x, uSeed, uReveal, worn, burn, loose);
  if (worn + burn + loose <= .002) discard;
  vec3 toEye = normalize(cameraPosition - vWorld);
  float facing = abs(dot(normalize(vNormal), toEye));
  // Glass: lighter at its top, a bright edge, brighter where it turns away (its curve), and a soft sheen down it.
  vec3 colour = mix(uFoot, uTop, vUv.y);
  float rim = 1.0 - smoothstep(0.0, 2.2, -d);
  float turn = pow(1.0 - facing, 2.0);
  float sheen = smoothstep(.15, .5, vUv.x) * (1.0 - smoothstep(.5, .85, vUv.x)) * .18 * vUv.y;
  float alpha = uGlass * (.7 + .3 * vUv.y) + turn * .25 + sheen;
  colour = mix(colour, uEdge, clamp(rim * .8 + turn * .4 + sheen, 0.0, 1.0));
  alpha = max(alpha, rim * .85);
  // A hairline of shade round its very edge, so it reads against a light ground.
  float line = 1.0 - smoothstep(0.0, 1.1, -d);
  colour = mix(colour, uShade, line * .5);
  alpha = max(alpha, line * .55);
  if (gl_FrontFacing && uHasMap > .5) {
    // The review written on it.
    vec4 ink = texture2D(uMap, vUv);
    colour = mix(colour, ink.rgb / max(ink.a, 1e-3), ink.a * uFace);
    alpha = max(alpha, ink.a * uFace);
  } else if (!gl_FrontFacing) {
    alpha *= .7;
  }
  // The pane only where it is worn in; the burning edge and the flecks over it, in the accent.
  alpha *= worn;
  colour = mix(colour, uBurn, clamp(burn * .9 + loose, 0.0, 1.0));
  alpha = max(alpha, max(burn * .95, loose * .8));
  gl_FragColor = vec4(colour, alpha * inside * uOpacity);
  #include <colorspace_fragment>
}
`;

/** The hand-drawn ring round the name (as in components/about), in a 100 × 40 box: its cubic pieces. */
const CIRCLE = [
  [[60, 4], [26, 1], [3, 9], [4, 21]],
  [[4, 21], [5, 34], [38, 38], [66, 36]],
  [[66, 36], [94, 34], [99, 23], [95, 12]],
  [[95, 12], [91, 3], [70, 2], [44, 6]],
];
const CIRCLE_POINTS = CIRCLE.flatMap(([a, b, c, d], n) => Array.from({ length: n === 3 ? 17 : 16 }, (_, i) => {
  const t = i / 16, u = 1 - t;
  return [0, 1].map(k => u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * d[k]);
}));

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mixHex = (a, b, t) => `#${new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString()}`;

export default class ReviewRing {
  /** `quotes`: [{ text, by }] (the name circled where it is in one). */
  constructor(scene, { quotes }) {
    this.outer = new THREE.Group();
    this.tilted = new THREE.Group();
    this.turning = new THREE.Group();
    this.outer.add(this.tilted);
    this.tilted.add(this.turning);
    this.outer.visible = false;
    scene.add(this.outer);
    this.angle = 0;
    // Its turn (rad/s), whether the hand holds it, the way its own slow turn goes (1 or -1: the front panes
    // going left first), and whether the pointer rests on it.
    this.velocity = 0;
    this.grabbed = false;
    this.way = -1;
    this.hovered = false;
    this.radius = 0;
    this.raycaster = new THREE.Raycaster();
    this.palette = null;
    // The panes in their order round the ring (as many as there are reviews; only `shown` of them out at a time).
    this.quotes = quotes;
    this.panes = quotes.map(quote => this.makePane(quote));
    this.panes.forEach(pane => this.turning.add(pane.mesh));
    this.shown = this.panes.length;
    // The reviews on no pane, waiting their turn (when fewer panes are out than there are reviews).
    this.waiting = [];
    // The words need their typeface: laid out once it has come.
    (document.fonts?.ready ?? Promise.resolve()).then(() => { this.fonts = true; this.redraw(); });
  }

  makePane(quote) {
    const material = new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: {
        uMap: { value: null }, uHasMap: { value: 0 },
        uCorner: { value: RING.corner }, uOpacity: { value: 0 }, uFace: { value: 1 }, uDpr: { value: 1 },
        uSize: { value: new THREE.Vector2(1, 1) },
        uTop: { value: new THREE.Color() }, uFoot: { value: new THREE.Color() }, uEdge: { value: new THREE.Color() }, uShade: { value: new THREE.Color() },
        uGlass: { value: .6 },
        uReveal: { value: 0 }, uSeed: { value: Math.random() * 40 }, uBurn: { value: new THREE.Color() },
      },
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
    mesh.frustumCulled = false;
    const pane = { mesh, material, quote, w: RING.pane, h: 80, circle: -1, back: false, canvas: document.createElement('canvas') };
    pane.texture = new THREE.CanvasTexture(pane.canvas);
    pane.texture.colorSpace = THREE.SRGBColorSpace;
    pane.texture.premultiplyAlpha = true;
    material.uniforms.uMap.value = pane.texture;
    return pane;
  }

  /** The scheme changed: the glass and the ink in its colours, the words drawn again. */
  paint(palette) {
    this.palette = palette;
    const night = new THREE.Color(palette.ground).getHSL({}).l < .4;
    const glass = night
      ? { top: mixHex(palette.ground, '#ffffff', .2), foot: mixHex(palette.ground, '#ffffff', .07), edge: mixHex(palette.ground, '#ffffff', .4), shade: '#000000', alpha: .66 }
      : { top: '#ffffff', foot: mixHex(palette.ground, palette.ink, .07), edge: '#ffffff', shade: mixHex(palette.ground, palette.ink, .28), alpha: .78 };
    this.panes.forEach(({ material }) => {
      const u = material.uniforms;
      u.uTop.value.set(glass.top);
      u.uFoot.value.set(glass.foot);
      u.uEdge.value.set(glass.edge);
      u.uShade.value.set(glass.shade);
      u.uGlass.value = glass.alpha;
      u.uBurn.value.set(palette.accent);
    });
    this.redraw();
  }

  redraw() {
    if (!this.fonts || !this.palette) return;
    this.rows = 0;
    this.panes.forEach(pane => this.drawQuote(pane, Math.max(0, pane.circle)));
    this.radius = 0;
    // (The panes' height is the words': the room the page keeps under the coin for them may have changed.)
    this.onResize?.();
  }

  /** A review's words, wrapped to `width` px of a pane in the context's font (drawn `S` times over): its lines. */
  wrap(g, quote, width, S) {
    const lines = [[]], space = g.measureText(' ').width / S;
    let used = 0;
    for (const word of `“${quote.text}”`.split(' ')) {
      const wide = g.measureText(word).width / S;
      if (used && used + space + wide > width) { lines.push([]); used = 0; }
      lines[lines.length - 1].push(word);
      used += (used ? space : 0) + wide;
    }
    return lines;
  }

  /** A review on its pane: who said it (their initial on a chip), the words, the name in them circled `circle` of the way round, who, five stars. */
  drawQuote(pane, circle) {
    const { quote, canvas } = pane, palette = this.palette, S = RING.sharp;
    const editorial = getComputedStyle(document.documentElement).getPropertyValue('--font-editorial').trim() || 'Georgia, serif';
    const body = getComputedStyle(document.body).fontFamily || 'sans-serif';
    const w = pane.w, pad = 14, chip = 26, x0 = pad + chip + 10, width = w - x0 - pad - 2, size = 14, lead = 18;
    const g = canvas.getContext('2d', TEXTURE_CANVAS);
    // The words, wrapped to the pane, the name kept whole. Every pane is one size, as tall as the longest review
    // needs (`rows` lines), so the ring is even all the way round; a shorter one is set in the middle of its pane.
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.font = `400 ${size * S}px ${editorial}`;
    const lines = this.wrap(g, quote, width, S);
    if (!this.rows) this.rows = Math.max(...this.quotes.map(other => this.wrap(g, other, width, S).length));
    const rows = Math.max(this.rows, lines.length), drop = (rows - lines.length) * lead / 2;
    const h = Math.max(pad * 2 + chip, 14 + rows * lead + 20 + 10);
    pane.h = h;
    const cw = Math.round(w * S), ch = Math.round(h * S);
    // (A new size needs a new texture on the GPU: the one there was sized by its first upload.)
    if (canvas.width !== cw || canvas.height !== ch) pane.texture.dispose();
    canvas.width = cw;
    canvas.height = ch;
    g.setTransform(S, 0, 0, S, 0, 0);
    g.clearRect(0, 0, w, h);
    // The chip.
    const top = 14 + drop;
    const grad = g.createLinearGradient(pad, top, pad + chip, top + chip);
    grad.addColorStop(0, mixHex(palette.accent, '#ffffff', .28));
    grad.addColorStop(1, palette.accent);
    g.fillStyle = grad;
    g.beginPath();
    g.roundRect(pad, top, chip, chip, 9);
    g.fill();
    g.fillStyle = '#ffffff';
    g.font = `400 13px ${editorial}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(quote.by[0].toUpperCase(), pad + chip / 2, top + chip / 2 + 1);
    // The words, the name in the accent and circled.
    g.textAlign = 'left';
    g.textBaseline = 'alphabetic';
    g.font = `400 ${size}px ${editorial}`;
    let y = top + size;
    for (const line of lines) {
      let x = x0;
      line.forEach((word, n) => {
        const name = word.indexOf('Saadi');
        if (name < 0) { g.fillStyle = palette.ink; g.fillText(word, x, y); }
        else {
          const before = word.slice(0, name), after = word.slice(name + 5);
          g.fillStyle = palette.ink;
          g.fillText(before, x, y);
          const at = x + g.measureText(before).width, wide = g.measureText('Saadi').width;
          g.fillStyle = palette.accent;
          g.fillText('Saadi', at, y);
          g.fillStyle = palette.ink;
          g.fillText(after, at + wide, y);
          if (circle > 0) this.drawCircle(g, at - 5, y - size * .82, wide + 10, size * 1.12, circle, palette.accent);
        }
        x += g.measureText(word).width + (n < line.length - 1 ? g.measureText(' ').width : 0);
      });
      y += lead;
    }
    // Who, and the stars.
    g.font = `600 9.5px ${body}`;
    g.letterSpacing = '1px';
    g.fillStyle = mixHex(palette.ink, palette.ground, .45);
    const by = quote.by.toUpperCase();
    const foot = y - lead + 18;
    g.fillText(by, x0, foot);
    g.fillStyle = palette.accent;
    g.font = `400 9px ${body}`;
    g.fillText('★★★★★', x0 + g.measureText(by).width + by.length + 8, foot);
    g.letterSpacing = '0px';
    pane.texture.needsUpdate = true;
    pane.material.uniforms.uHasMap.value = 1;
    pane.circle = circle;
  }

  drawCircle(g, x, y, w, h, amount, colour) {
    const count = Math.max(2, Math.round(CIRCLE_POINTS.length * amount));
    g.strokeStyle = colour;
    g.lineWidth = 1.3;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.beginPath();
    CIRCLE_POINTS.slice(0, count).forEach(([px, py], i) => {
      const X = x + px / 100 * w, Y = y + py / 40 * h;
      if (i) g.lineTo(X, Y); else g.moveTo(X, Y);
    });
    g.stroke();
  }

  /** Each pane's curved sheet, for a ring of radius R: an arc of a cylinder as wide as the pane, as tall. */
  shape(R) {
    if (Math.abs(R - this.radius) < .5) return;
    this.radius = R;
    this.panes.forEach(pane => {
      const span = pane.w / R;
      pane.mesh.geometry.dispose();
      pane.mesh.geometry = new THREE.CylinderGeometry(R, R, pane.h, 28, 1, true, -span / 2, span);
      pane.material.uniforms.uSize.value.set(pane.w, pane.h);
    });
  }

  /**
   * This frame: round a coin at (x, y) (screen px), radius r, `open` (0 → 1)
   * of the way. Returns whether it is drawn.
   */
  place({ x, y, r, open, dt, dpr, camera }) {
    if (!this.fonts || !this.palette || open <= .001) { this.hide(); return false; }
    this.outer.visible = true;
    const { R, k, n } = this.size(r);
    this.shape(R);
    this.show(n);
    this.outer.scale.setScalar(k);
    // Turning slowly by itself (the way it was last turned by hand), unless the hand has it or the pointer rests on it;
    // let go with a spin, it runs on and eases back to that.
    if (!this.grabbed) {
      const want = reducedMotion || this.hovered ? 0 : RING.drift * this.way;
      const settle = Math.abs(this.velocity) > RING.drift * 1.5 ? RING.friction : RING.ease;
      this.velocity = want + (this.velocity - want) * Math.exp(-settle * dt);
      this.angle += this.velocity * dt;
    }
    // Round the coin, lowered just enough that the panes at its front stand clear below it (their tops `gap` px under
    // its foot, seen nearer and so larger: d / (d - z)), so a review is never read through the coin; the panes at the
    // back still pass behind it, so it stays inside the ring.
    const drop = this.drop(r, camera);
    this.outer.position.set(x, -(y + drop), 0);
    this.outer.rotation.set(0, 0, RING.lean);
    this.tilted.rotation.set(RING.tilt, 0, 0);
    this.turning.rotation.set(0, this.angle, 0);
    const count = this.shown;
    this.panes.slice(0, count).forEach((pane, i) => {
      // Worn into being, one after another round the ring (and away again the same way).
      const t = Math.min(1, Math.max(0, (open - i / count * RING.stagger) / (1 - RING.stagger)));
      const theta = i / count * Math.PI * 2;
      pane.mesh.rotation.set(0, theta, 0);
      pane.mesh.scale.setScalar(1);
      const u = pane.material.uniforms;
      u.uReveal.value = t;
      u.uOpacity.value = t > 0 ? 1 : 0;
      u.uDpr.value = dpr;
      // Read only while it faces this way enough.
      const facing = Math.cos(theta + this.angle);
      u.uFace.value = smooth(.15, .55, facing);
      // Round the back, out of sight, a pane takes the next review waiting its turn (when not all have a pane).
      const back = facing < -.6;
      if (back && !pane.back && this.waiting.length) {
        this.waiting.push(pane.quote);
        pane.quote = this.waiting.shift();
        pane.circle = -1;
      }
      pane.back = back;
      // The front drawn over the back.
      pane.mesh.renderOrder = 10 + Math.round((facing + 1) * 10);
      // The name circled once the pane is out.
      const circle = smooth(.7, 1, t);
      if (Math.abs(circle - pane.circle) > .02 || (circle === 1 && pane.circle !== 1)) this.drawQuote(pane, circle);
    });
    return true;
  }

  /**
   * Its size round a coin of radius `r`: `k`, the whole ring's scale (smaller round a smaller coin, never too small to
   * read); its radius `R` before that scale, so that on the screen it is `radius` of the coin's and inside the screen's
   * width; and `n`, how many panes go round it without crowding one another.
   */
  size(r) {
    // The panes: full size round a big coin, smaller round a smaller one, but never too small to read.
    const k = Math.min(1, Math.max(RING.least, r / RING.fullAt));
    // The ring on the screen: `radius` of the coin's, and its sides inside the room the page gives it (`room`: either
    // side of the coin's middle, px), or else clear of the screen's edges.
    const room = this.room > 0 ? this.room : this.viewW ? this.viewW / 2 - RING.edge : Infinity;
    const want = Math.min(r * RING.radius, room);
    // As many panes as go round it (the fewest at least, all at most), and the ring as wide as they ask.
    const step = RING.pane * RING.apart, all = this.panes.length;
    const n = Math.max(Math.min(RING.fewest, all), Math.min(all, Math.floor(want / k * Math.PI * 2 / step)));
    const R = Math.max(want / k, n * step / (Math.PI * 2));
    return { R, k, n };
  }

  /** `n` panes out round the ring: the rest put away, their reviews waiting to be written onto one round the back. */
  show(n) {
    if (n === this.shown) return;
    this.shown = n;
    const out = this.panes.slice(0, n), on = new Set(out.map(pane => pane.quote));
    this.waiting = this.quotes.filter(quote => !on.has(quote));
    this.panes.forEach((pane, i) => { pane.mesh.visible = i < n; });
    this.radius = 0;
  }

  /** How far the ring's middle is set below the coin's (px), round a coin of radius `r`: its front panes clear under it. */
  drop(r, camera) {
    const { R, k } = this.size(r), sinT = Math.sin(RING.tilt), cosT = Math.cos(RING.tilt);
    const tallest = Math.max(...this.panes.map(pane => pane.h));
    const distance = camera?.position.z ?? 1e5, near = distance / (distance - R * k * cosT);
    return Math.max(0, r + RING.gap - near * (R * k * sinT - tallest * k / 2 * cosT));
  }

  /**
   * How far below the foot of a coin of radius `r` the ring reaches on the screen (px): the panes at its front, which
   * stand `gap` under the coin (place), as tall as they are seen there. For the page to keep that room under it.
   */
  below(r, camera) {
    const { R, k } = this.size(r), cosT = Math.cos(RING.tilt);
    const tallest = Math.max(...this.panes.map(pane => pane.h));
    const distance = camera?.position.z ?? 1e5, near = distance / (distance - R * k * cosT);
    return RING.gap + near * tallest * k * cosT;
  }

  /**
   * How far above the top of a coin of radius `r` the ring reaches on the screen (px, 0 if it does not): the panes at
   * its back, which rise above it at the sides (seen from above, and leaning). For the page to keep that room over it.
   */
  above(r, camera) {
    const { R, k } = this.size(r), sinT = Math.sin(RING.tilt), cosT = Math.cos(RING.tilt);
    const tallest = Math.max(...this.panes.map(pane => pane.h));
    const distance = camera?.position.z ?? 1e5, far = distance / (distance + R * k * cosT);
    const top = far * (R * k * sinT + tallest * k / 2 * cosT) + R * k * Math.abs(Math.sin(RING.lean));
    return Math.max(0, top - this.drop(r, camera) - r);
  }

  /** Whether there is a pane (worn in) under the pointer (screen px): somewhere to take hold of the ring. */
  at(pointer, camera) {
    if (!this.outer.visible) return false;
    // (Or just beside one: a fingertip in the gap between two panes, or on an edge, takes hold of it too.)
    const reach = 16;
    return [[0, 0], [-reach, 0], [reach, 0], [0, -reach], [0, reach]]
      .some(([dx, dy]) => this.under({ x: pointer.x + dx, y: pointer.y + dy }, camera));
  }

  /** Taken hold of. */
  grab() { this.grabbed = true; this.velocity = 0; }

  /** Dragged `dx` px across the screen: the pane under the hand goes with it (at the ring's front, a px is 1 / R rad). */
  drag(dx) { this.angle += dx / Math.max(1, this.radius * this.outer.scale.x); }

  /** Let go, moving `speed` px/s across the screen: it runs on and comes to rest. */
  release(speed) {
    this.grabbed = false;
    const rate = speed / Math.max(1, this.radius * this.outer.scale.x);
    this.velocity = Math.max(-RING.fastest, Math.min(RING.fastest, rate));
    // (Its own slow turn goes on the way it was flung.)
    if (Math.abs(rate) > RING.drift) this.way = Math.sign(rate);
  }

  /** The pointer resting on a pane (or not): it eases to a stop, to read, and back into its turn. */
  point(on) { this.hovered = on; }

  /** The pane under the pointer (screen px), if any. */
  under(pointer, camera) {
    if (!pointer || !this.viewW) return null;
    this.raycaster.setFromCamera({ x: pointer.x / this.viewW * 2 - 1, y: -(pointer.y / this.viewH) * 2 + 1 }, camera);
    const hit = this.raycaster.intersectObjects(this.panes.slice(0, this.shown).map(pane => pane.mesh), false)
      .find(({ object }) => this.panes.find(pane => pane.mesh === object).material.uniforms.uReveal.value > .5);
    return hit ? this.panes.find(pane => pane.mesh === hit.object) : null;
  }

  /** The screen's size (px), for the pointer and the coin's place in the drawing. */
  setView(width, height) {
    this.viewW = width;
    this.viewH = height;
  }

  hide() {
    this.outer.visible = false;
    this.grabbed = false;
    this.hovered = false;
    // (Shown again, it eases back into its turn from still.)
    this.velocity = 0;
  }

  dispose() {
    this.panes.forEach(pane => { pane.mesh.geometry.dispose(); pane.material.dispose(); pane.texture.dispose(); });
    this.outer.removeFromParent();
  }
}
