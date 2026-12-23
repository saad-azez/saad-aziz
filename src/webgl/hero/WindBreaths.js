import * as THREE from 'three';
import { HAT } from './hatColours.js';
import { BREEZE } from './breeze.js';
import { LITE } from '../../lib/device.js';

/**
 * The breaths the breeze comes in, one at a time. The air itself is never drawn: a breath is seen by what it moves as it
 * gets there (`at`: the hat, the rope), and by a few bits of straw it has off the hat, blown along behind the word.
 *
 * Every straw is a path with the time it gets to each point of it, and the shader draws only the bit it is at, so nothing
 * moves here but the clock. The paths are made afresh for each breath, into the same buffers.
 */
const STRAWS = LITE ? 2 : 3, POINTS = 50, TOTAL = STRAWS * POINTS;
/** How fast the one that takes the hat goes, of the others: it goes along with it. */
const CARRY = .62;
/** How long a straw is, as the time it takes to pass (s). */
const LONG = .07;

const VERTEX = /* glsl */ `
uniform float uNow;
attribute vec2 aAcross;
attribute vec3 aStraw;
attribute float aSide;
varying float vSide, vAge;
void main() {
  // aStraw: when it is here, how wide it is, its seed.
  float age = (uNow - aStraw.x) / ${LONG};
  vSide = aSide; vAge = age;
  // Fine at both ends, and turning over as it goes.
  float wide = (.3 + .7 * abs(sin(aStraw.x * 9.0 + aStraw.z * 40.0))) * smoothstep(0.0, .3, age) * (1.0 - smoothstep(.7, 1.0, age));
  vec3 p = position;
  p.xy += aAcross * aSide * aStraw.y * wide * .5;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}
`;

const FRAGMENT = /* glsl */ `
uniform vec3 uStraw;
uniform float uFade;
varying float vSide, vAge;
void main() {
  if (vAge <= 0.0 || vAge >= 1.0) discard;
  float alpha = clamp((.9 - abs(vSide)) / max(fwidth(vSide), .001) + .5, 0.0, 1.0) * uFade;
  if (alpha < .01) discard;
  gl_FragColor = vec4(uStraw, 1.0);
  #include <colorspace_fragment>
  gl_FragColor *= alpha;
}
`;

const ease = t => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };

export default class WindBreaths {
  constructor() {
    const geometry = new THREE.BufferGeometry(), index = [];
    const add = (name, size) => {
      const attribute = new THREE.BufferAttribute(new Float32Array(TOTAL * 2 * size), size).setUsage(THREE.DynamicDrawUsage);
      geometry.setAttribute(name, attribute);
      return attribute;
    };
    this.position = add('position', 3);
    this.across = add('aAcross', 2);
    this.straw = add('aStraw', 3);
    const side = add('aSide', 1);
    for (let i = 0; i < TOTAL; i++) {
      side.array[i * 2] = -1; side.array[i * 2 + 1] = 1;
      const a = i * 2;
      if ((i + 1) % POINTS) index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    geometry.setIndex(index);
    this.uniforms = { uNow: { value: -1 }, uFade: { value: 1 }, uStraw: { value: new THREE.Color(HAT.brim) } };
    // (Only where nothing is drawn yet: the canvas is clear, its alpha 0, where the page shows.)
    this.mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
      vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: this.uniforms,
      transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, forceSinglePass: true,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneMinusDstAlphaFactor, blendDst: THREE.OneFactor,
    }));
    this.mesh.name = 'straw';
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    this.rest();
  }

  /** Still, and a little while till it is not. */
  rest() {
    this.since = this.until = -1;
    this.next = 1;
    this.breath = null;
  }

  /** Whether the last breath has gone by, and the next is due. */
  due(now) { return now >= this.next; }

  /**
   * A breath of it, setting off at `now` from the edge of the screen. `dir`: which way (±1); `half` the screen's width; the
   * hat `{ x, y, size }`; `unit`: a px, in the word's units. `carry`: it is to take the hat with it.
   */
  breathe(now, { dir, half, hat, unit = .26, carry = false }, random = Math.random) {
    const between = (a, b) => a + (b - a) * random(), from = -half - 12, speed = BREEZE.speed * (carry ? CARRY : 1);
    this.breath = { at: now, dir, from, speed, hard: carry ? 1 : between(.55, .8) };
    this.next = now - from * 2 / speed + between(1, 2.4);
    if (!hat || (!carry && random() < .5)) return;
    this.since = Infinity;
    for (let n = 0; n < STRAWS; n++) {
      const reach = between(150, 280), side = between(-.35, .35), fall = between(18, 44), turn = between(0, 6.28), seed = random();
      const start = now + (hat.x * dir - from) / speed + between(.15, .6);
      this.since = Math.min(this.since, start);
      const xs = [], ys = [];
      for (let i = 0; i < POINTS; i++) {
        const t = i / (POINTS - 1), when = start + t * reach / (speed * .75);
        xs.push(hat.x + side * hat.size + dir * t * reach);
        ys.push(hat.y - hat.size * .1 + 8 * Math.sin(Math.min(1, t * 2) * Math.PI / 2) - fall * t * t + Math.sin(t * reach * .05 + turn) * 5 * t);
        for (let k = 0; k < 2; k++) {
          const v = (n * POINTS + i) * 2 + k;
          this.position.setXYZ(v, xs[i], ys[i], 0);
          this.straw.setXYZ(v, when, Math.max(1.1, 1.1 * unit), seed);
        }
        this.until = Math.max(this.until, when + LONG);
      }
      for (let i = 0; i < POINTS; i++) {
        const a = Math.max(0, i - 1), b = Math.min(POINTS - 1, i + 1), dx = xs[b] - xs[a], dy = ys[b] - ys[a], l = Math.hypot(dx, dy) || 1;
        for (let k = 0; k < 2; k++) this.across.setXY((n * POINTS + i) * 2 + k, -dy / l, dx / l);
      }
    }
    for (const attribute of [this.position, this.across, this.straw]) attribute.needsUpdate = true;
    // (Not before the last of them is gone.)
    this.next = Math.max(this.next, this.until);
  }

  /** How long after it sets off a breath that is to take the hat gets to `x` (s). */
  static reaches(x, { dir, half }) { return (x * dir + half + 12) / (BREEZE.speed * CARRY); }

  /** How hard the breath now going by blows at `x`, -1 → 1: as it gets there, and dying off behind it. */
  at(x, now) {
    const { breath } = this;
    if (!breath) return 0;
    const s = now - breath.at - (x * breath.dir - breath.from) / breath.speed;
    return s <= 0 ? 0 : breath.dir * breath.hard * ease(s / .25) * Math.exp(-Math.max(0, s - .25) * 2.2);
  }

  /** The clock (s), and how much of the straw is let show. */
  show(now, fade) {
    this.mesh.visible = fade > 0 && now >= this.since && now < this.until;
    this.uniforms.uNow.value = now;
    this.uniforms.uFade.value = fade;
  }

  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
