import * as THREE from 'three';

/** The hat's size, to the width of the S. */
export const HAT_SIZE = 1.2;

/**
 * The model's brim is not level: it leans near 12 degrees to a side, about a plane `rise` up it (measured from
 * straw_hat.glb, to its size), so that turned about it hung over a letter one way round and stood off it another. Stood
 * straight, about the middle of the brim's plane, it sits the same whichever way it is turned.
 */
const BRIM = { rise: .1273, x: -.1599, z: .1314 };
export function levelHat(mesh) {
  const level = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(-BRIM.x, 1, -BRIM.z).normalize(), new THREE.Vector3(0, 1, 0));
  mesh.quaternion.premultiply(level);
  mesh.position.sub(new THREE.Vector3(0, BRIM.rise, 0)).applyQuaternion(level);
}

/**
 * How each letter wears it, in the letter's own units (the font at cap 70): its top up inside the crown, which is what
 * holds it, and the front of the brim over no more than the first few units of its face, so that all of the letter is
 * still read. `position` is the middle of the brim's plane; `contact` where the crown rests on it, which it rocks about.
 * (On the D it keeps to the left, clear of the coin on the i.)
 *
 * `ways`: how it may come down there, each `[turned, tipped]`: turned about its own crown, and tipped to the right (+)
 * or the left (-) from its seat (rad). (scripts/check-props.mjs: in all of them the letter's top is inside the crown and
 * under the hat, and no more of it than that.)
 */
export const HAT_SEATS = [
  { position: [5, 30.6, 0], rotation: [.16, 0, -.06], contact: [5, 35.4, 0], ways: [[0, 0], [3.9, .05], [4.7, .02], [5.7, -.05]] },
  { position: [-2, 29.5, 0], rotation: [.16, 0, .03], contact: [-2, 34.9, 0], ways: [[.6, .08], [2.2, -.1], [3.4, .1], [4.6, -.08], [5.6, .05], [1.3, -.06]] },
  { position: [-2, 29.5, 0], rotation: [.16, 0, -.03], contact: [-2, 34.9, 0], ways: [[.9, -.08], [2.4, .08], [3.7, -.08], [4.9, .1], [5.8, .02], [2.9, -.1]] },
  { position: [-7, 32, 0], rotation: [.16, 0, 0], contact: [-7, 34.5, 0], ways: [[4.35, .03], [3.7, 0], [3.95, -.05], [4.7, -.03]] },
];

const TURN = Math.PI * 2, X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
/**
 * A flight, in seconds: rocked on its letter as the wind gets under it (`catch`), then up, over and down (`air`, and
 * `each` for every letter further than the next), and the rocking it comes to rest with (`settle`).
 */
const TIME = { catch: .45, air: 2, each: .5, settle: 1.1 };
/**
 * And then the wind lets go of it, and it drops: `gravity` (units/s2; light, it is straw), from the `arc` it is carried
 * over in (how far up the middle of it is, where there is room), and as it lands two bounces, each `[how high, how long]`.
 */
const FALL = { gravity: 190, arc: 6, bounces: [[1.5, .2], [.4, .11]] };
/** How far over the tops of the letters its brim's plane goes by, and how much of it is over that plane (the letters 70 tall). */
const OVER = 12, TALL = 22;
const smooth = t => { t = THREE.MathUtils.clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const smoother = t => { t = THREE.MathUtils.clamp(t, 0, 1); return t * t * t * (t * (t * 6 - 15) + 10); };
// Kept and reused: these run every frame, and on a phone garbage collected is frames lost.
const tempA = new THREE.Vector3();
const tempQuat = new THREE.Quaternion();
const tempEuler = new THREE.Euler();

/** From letter to letter on the wind: lifted straight up off the one, carried over the tops of them, and set down on the next. */
export default class HatFlight {
  constructor(props) {
    this.props = props;
    this.hat = props.hat;
    this.owner = props.owner;
    this.unit = this.owner.capHeight / 70;
    this.current = 0;
    this.intensity = 0;
    this.angle = 0;
    this.spots = [this.seat(0, HAT_SEATS[0].ways[0])];
  }

  /** Letter `index` wearing it one of its `ways`; in the S's units, whose child the hat is. */
  seat(index, [turned, tipped]) {
    const { letters } = this.owner, seat = HAT_SEATS[index], { scale } = this.hat;
    const offset = letters[index].userData.stood ?? letters[index].position, from = letters[0].userData.stood ?? letters[0].position;
    const at = v => new THREE.Vector3().fromArray(v).multiplyScalar(this.unit).add(offset).sub(from);
    const contact = at(seat.contact), quaternion = this.pose(seat.rotation, turned, tipped, new THREE.Quaternion());
    const position = at(seat.position).sub(contact).applyAxisAngle(Z, -tipped).add(contact);
    const anchor = contact.clone().sub(position).applyQuaternion(quaternion.clone().invert()).divide(scale);
    return { index, way: [turned, tipped], rotation: seat.rotation, turned, tipped, position, quaternion, contact, anchor };
  }

  pose(rotation, turned, tipped, out) {
    return out.setFromEuler(tempEuler.fromArray(rotation)).multiply(tempQuat.setFromAxisAngle(Y, turned)).premultiply(tempQuat.setFromAxisAngle(Z, -tipped));
  }

  prepare() {
    if (this.spots.length > 1) return;
    for (const index of [1, 2, 3]) {
      this.spots.push(this.seat(index, HAT_SEATS[index].ways[0]));
      this.props.addHatShade(index);
    }
  }

  /**
   * Where the wind, blowing `dx` (±1), would take it from here: to the next letter down the wind, or now and then the one
   * after; null if there is none that way. `room`: the height of what is over the word (its units, from the word's
   * middle), which it keeps under.
   */
  plan(dx, { room = Infinity, random = Math.random } = {}) {
    this.prepare();
    const { current, unit } = this, down = [0, 1, 2, 3].filter(i => (i - current) * dx > 0).sort((a, b) => (a - b) * dx);
    if (!down.length) return null;
    const to = down[down.length > 1 && random() < .25 ? 1 : 0], source = this.spots[current];
    // Down any way that suits it, tipped the way it was blown for choice; turning the way it is blown, never far.
    const turnTo = way => { let turn = (way[0] - source.turned) * dx % TURN; if (turn < Math.PI * .4) turn += TURN; return turn * dx; };
    const ways = HAT_SEATS[to].ways.map(way => ({ way, turn: turnTo(way), cost: Math.abs(turnTo(way)) + (way[1] * dx < 0 ? 1.2 : 0) + random() * 2.5 }));
    const { way, turn } = ways.sort((a, b) => a.cost - b.cost)[0];
    const top = this.owner.capHeight / 2, { letters } = this.owner, middle = (letters[0].userData.stood ?? letters[0].position).y;
    const target = this.seat(to, way), air = TIME.air + TIME.each * (Math.abs(to - current) - 1), ceiling = room - TALL * unit - middle;
    const height = Math.max(22 * unit, Math.min(top + OVER * unit - middle, ceiling));
    const arc = THREE.MathUtils.clamp(ceiling - height, 0, FALL.arc * unit), g = FALL.gravity * unit;
    // When it is let go of, already on its way down the far side of the arc, so as to be down by the end.
    const sink = arc * Math.PI / (air - .3), drop = Math.max(unit, height - target.position.y);
    const fall = (Math.sqrt(sink * sink + 2 * g * drop) - sink) / g;
    return { source, target, from: current, to, dx, turn, time: 0, air, height, arc, fall, sink };
  }

  launch(plan) {
    if (this.flight || !plan) return;
    this.flight = plan;
    this.props.setHatShade(plan.target);
  }

  /** On by `dt`. Returns whether it is flying. */
  step(dt) {
    const { flight, hat } = this;
    if (!flight) { this.intensity = 0; return false; }
    flight.time += dt;
    const { source, target, air, dx, height, arc, fall, sink } = flight, time = flight.time - TIME.catch;
    flight.lean ??= this.angle;
    if (time < 0) {
      // The wind gets under it: over to one side and further, until it is off.
      const c = flight.time / TIME.catch;
      this.intensity = .3 + .5 * c;
      this.rest(source, THREE.MathUtils.lerp(flight.lean, .1 * dx, smooth(c)) + Math.sin(c * Math.PI * 3) * .035 * smooth(c * 2) * smooth(2 - c * 2));
    } else if (time < air) {
      const t = time / air, across = smoother((t - .2) / .6), dropped = time - (air - fall);
      // Straight up, out of its letter and over it; across, in an arc; and let go of, straight down, faster and faster.
      hat.position.lerpVectors(source.position, target.position, across);
      hat.position.y = dropped < 0
        ? THREE.MathUtils.lerp(source.position.y, height, smoother(t / .36)) + arc * Math.sin(Math.PI * time / (air - fall)) * smooth(t / .3)
        : THREE.MathUtils.lerp(height, target.position.y, (sink * dropped + (height - target.position.y - sink * fall) * (dropped / fall) ** 2) / (height - target.position.y));
      // Level as it goes by, but for its nose: down the wind as it is carried off, and up as it slows to come down.
      const level = smooth(t / .26) * smooth((1 - t) / .26), bank = .15 * dx * Math.sin(TURN * smooth((t - .08) / .84)) * level;
      const nod = v => v * (1 - .7 * level);
      this.pose(source.rotation.map((v, i) => nod(THREE.MathUtils.lerp(v, target.rotation[i], across))), source.turned + flight.turn * smoother((t - .1) / .8),
        THREE.MathUtils.lerp(source.tipped, target.tipped, across) * (1 - level) + bank + .1 * dx * (1 - smooth(t / .25)), hat.quaternion);
      // (It was leaning about where it rested, not about its own middle.)
      const off = 1 - smooth(t / .25);
      if (off > 0) hat.position.add(tempA.copy(source.position).sub(source.contact).applyAxisAngle(Z, -.1 * dx).add(source.contact).sub(source.position).multiplyScalar(off));
      this.intensity = .45 + .35 * Math.sin(Math.PI * t);
      this.props.hatMesh.material.uniforms?.uHatAnchor?.value.copy(t < .5 ? source.anchor : target.anchor);
    } else {
      // Down: it bounces, and rocks where it rests, less and less.
      const s = time - air;
      this.intensity = .45 * Math.exp(-s * 4);
      this.rest(target, Math.sin(s * 9) * Math.exp(-s * 4.2) * .075 * dx * smooth((TIME.settle - s) * 4));
      let since = s;
      for (const [high, long] of FALL.bounces) {
        if (since < long) { hat.position.y += high * this.unit * 4 * (since / long) * (1 - since / long); break; }
        since -= long;
      }
      if (s >= TIME.settle) {
        this.spots[flight.to] = target;
        this.current = flight.to;
        this.flight = null;
        this.intensity = 0;
        this.rest(target, 0);
      }
    }
    return true;
  }

  /** On its letter as `spot` has it, leaning `angle` (rad) more to the right, about where the crown rests. */
  rest(spot, angle) {
    this.angle = angle;
    this.hat.quaternion.copy(spot.quaternion).premultiply(tempQuat.setFromAxisAngle(Z, -angle));
    this.hat.position.copy(spot.contact).sub(tempA.copy(spot.anchor).multiply(this.hat.scale).applyQuaternion(this.hat.quaternion));
    this.props.hatMesh.material.uniforms?.uHatAnchor?.value.copy(spot.anchor);
  }

  rock(angle) { if (!this.flight) this.rest(this.spots[this.current], angle); }

  /** How much letter `index` wears it, 0 → 1 (for the shade under its brim). */
  worn(index) {
    const { flight } = this;
    if (!flight) return index === this.current ? 1 : 0;
    const t = (flight.time - TIME.catch) / flight.air;
    return Math.max(index === flight.from ? 1 - smooth(t / .22) : 0, index === flight.to ? smooth((t - .78) / .22) : 0);
  }

  /** At rest at once on the letter that has it, or the one it was on its way to: where it is when it is next seen. */
  land() {
    const { flight } = this;
    if (flight) { this.spots[flight.to] = flight.target; this.current = flight.to; }
    this.flight = null; this.intensity = 0;
    this.rest(this.spots[this.current], 0);
  }

  /** Back on the S, as it is first put on. */
  reset() {
    this.flight = null; this.current = 0; this.intensity = 0;
    this.spots[0] = this.seat(0, HAT_SEATS[0].ways[0]);
    this.props.setHatShade(this.spots[0]);
    this.rest(this.spots[0], 0);
  }
}
