import * as THREE from 'three';
import gsap from 'gsap';
import { reducedMotion } from '../../brand/motion.js';
import { viewHeight } from '../../lib/viewport.js';
import { LITE } from '../../lib/device.js';
import Breeze from './breeze.js';
import WindBreaths from './WindBreaths.js';

/** Springs (rad/s, damping), and how far a full breath of it pushes them: the hat on its letter, the rope's hanging ends. */
const LEAN = { w: 7, z: .2, by: .055 };
const SWAY = { w: 4, z: .16, by: 8 };
/** The hat goes: with the first breath after so long, and then after so long again (s: the least, and as much more at most). */
const GOES = { first: 3.5, wait: 5, more: 3 };

// Kept and reused: this runs every frame, and on a phone garbage collected is frames lost.
const worldDirection = new THREE.Vector3();
const inverse = new THREE.Quaternion();
const spring = () => ({ a: 0, v: 0 });
const push = (s, { w, z }, to, dt) => {
  for (let left = dt; left > 1e-6; left -= .008) {
    const h = Math.min(left, .008);
    s.v += (w * w * (to - s.a) - 2 * z * w * s.v) * h;
    s.a += s.v * h;
  }
};

/**
 * The wind over the word: a light breeze (breeze.js) that comes in breaths (WindBreaths). It is not drawn, but seen by what
 * it moves: the hat rocks and its brim lifts, the rope ripples and its ends swing, a few bits of straw go by. Now and then
 * a breath takes the hat with it to the next letter (HatFlight). The word itself does not move.
 */
export default class Wind {
  /** `rope`: the uniforms the rope is blown by (Props ROPE_WIND). */
  constructor(owner, hat, uniforms, rope) {
    Object.assign(this, { owner, hat, uniforms, rope });
    this.breeze = new Breeze();
    this.lean = spring();
    this.ends = [spring(), spring()];
    this.now = 0;
    this.goes = GOES.first;
    this.tick = this.tick.bind(this);
    if (!reducedMotion) {
      this.breaths = new WindBreaths();
      owner.props.group?.add(this.breaths.mesh);
    }
    this.start();
  }

  /** Blowing, for as long as the hat is there to be blown. */
  start() {
    if (reducedMotion || this.ticking) return;
    gsap.ticker.add(this.tick);
    this.ticking = true;
  }

  awake() {
    const { owner, hat } = this;
    return hat.visible && owner.visible && owner.atRest && !owner.offstage && !owner.dotHidden && !document.hidden
      // (The i has a hop of its own to finish as the rope comes in.)
      && !owner.props.ropeIntro?.isActive() && !gsap.isTweening(hat.position) && !gsap.isTweening(hat.rotation);
  }

  /** The hat's place in the word (its seats are in the S's own). */
  hatAt() {
    const { letters } = this.owner, s = letters[0].position;
    return { x: s.x + this.hat.position.x, y: s.y + this.hat.position.y + this.hat.scale.x * .07, size: this.hat.scale.x };
  }

  /** How far up it is from the word's middle to what is over it (the header). */
  room() {
    const { band, word } = this.owner;
    return band ? (viewHeight() / 2 - band.top - word.position.y) / word.scale.x : Infinity;
  }

  tick(_, deltaMs) {
    const { owner, hat, uniforms, breeze, rope } = this, { hatFlight: flight, hatWorn = 0 } = owner.props;
    if (!this.awake()) {
      if (this.moving) { this.still(); owner.render(); }
      return;
    }
    this.moving = true;
    const dt = Math.min(deltaMs || 16, 50) / 1000;
    // Let go of as the rope and the hat are worn away with the scroll.
    const hold = Math.max(0, 1 - hatWorn * 4), free = !hatWorn && !(owner.props.feed?.uFeed.value > 0);
    breeze.step(dt);
    this.now += dt;
    const unit = 1 / owner.word.scale.x, dir = Math.sign(breeze.flow) || 1;
    this.goes -= dt;
    if (free && Math.abs(breeze.flow) > .4 && !flight.flight && !this.taking && this.breaths.due(this.now)) {
      const air = { dir, half: window.innerWidth / 2 * unit, hat: this.hatAt(), unit, room: this.room() };
      // Due to go, and a letter that way to go to: this breath takes it, as it gets there.
      const plan = this.goes < 0 ? flight.plan(dir, { room: air.room }) : null;
      this.breaths.breathe(this.now, { ...air, carry: Boolean(plan) });
      if (plan) this.taking = { plan, at: this.now + WindBreaths.reaches(air.hat.x - dir * air.hat.size * .5, air) };
    }
    if (this.taking && this.now >= this.taking.at) {
      if (free) flight.launch(this.taking.plan);
      this.taking = null;
      this.goes = GOES.wait + Math.random() * GOES.more;
    }
    this.breaths.show(this.now, hold);
    flight.step(dt);
    const blows = x => breeze.at(x) * .3 + this.breaths.at(x, this.now), force = blows(this.hatAt().x) * hold;
    push(this.lean, LEAN, flight.flight ? 0 : force * LEAN.by, dt);
    flight.rock(this.lean.a * hold);

    // The brim: the wind's heading, in the hat's own axes.
    const pressure = Math.max(Math.abs(force) * .7, flight.intensity * hold);
    worldDirection.set(dir, .25, 0);
    hat.updateWorldMatrix(true, false);
    hat.getWorldQuaternion(inverse).invert();
    uniforms.uWindDirection.value.copy(worldDirection).applyQuaternion(inverse).normalize();
    uniforms.uWind.value = pressure;
    uniforms.uStorm.value = THREE.MathUtils.smoothstep(pressure, .5, 1.25);
    uniforms.uWindTime.value += dt * .7;

    // The rope: a ripple along it, and its hanging ends.
    if (rope.uTails.value.x) {
      this.ends.forEach((end, i) => push(end, SWAY, blows(rope.ends[i]) * SWAY.by * (rope.swing ?? 1), dt));
      rope.uSway.value.set(this.ends[0].a * hold, this.ends[1].a * hold);
    }
    rope.uBreeze.value.set(breeze.phase, breeze.flow * hold * .7);

    // (On a phone drawn at half the rate, but for the hat's flight.)
    this.frame = (this.frame ?? 0) + 1;
    if (hold > 0 && (!LITE || flight.flight || this.frame % 2 === 0)) owner.render();
  }

  /** Everything as it is with no wind at all: the hat on the letter it is on, or was going to. */
  still() {
    const { owner, uniforms, rope } = this, flight = owner.props.hatFlight;
    const { moving } = this;
    this.moving = false;
    this.taking = null;
    this.goes = GOES.first;
    this.now = 0;
    // (It gets up again the way the hat has somewhere to go.)
    this.breeze.reset((flight?.flight?.to ?? flight?.current) === 3 ? -1 : 1);
    this.breaths?.rest();
    this.breaths?.show(0, 0);
    for (const s of [this.lean, ...this.ends]) s.a = s.v = 0;
    if (flight?.flight || moving) flight?.land();
    uniforms.uWind.value = uniforms.uStorm.value = 0;
    rope.uBreeze.value.set(0, 0);
    rope.uSway.value.set(0, 0);
  }

  reset() { this.still(); }

  /** Nothing left of it: no frame of its own. */
  stop() {
    if (this.ticking) gsap.ticker.remove(this.tick);
    this.ticking = false;
    this.still();
  }

  dispose() { this.stop(); this.breaths?.dispose(); }
}
