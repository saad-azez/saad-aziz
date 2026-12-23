/**
 * The hero's weather: a light breeze that never quite stops. It blows one way for a while, dies down, and comes round
 * the other way; and all the time it swells and slackens, the swells drifting along the word. Nothing here draws: it
 * says how the air moves at any place along the word (`at`), and everything the wind touches asks it.
 *
 * In the word's units (the letters are 70 tall).
 */
export const BREEZE = {
  /** How fast what it carries goes (/s). */
  speed: 185,
  /** How long it blows one way (s: the least, and as much again at most), and how long it takes to come round. */
  steady: 28, more: 8, round: 5,
};
/** The swells: how close together (rad a unit), how fast they pass (rad/s), and the least and most of the breeze in them. */
const CLOSE = .018, PASS = 1.15, LOW = .56, SWELL = .44;

/** The same as `at`, for the rope's shader. uBreeze: how far the swells have come, and which way and how hard it blows. */
export const BREEZE_AT = /* glsl */ `
uniform vec2 uBreeze;
float breezeAt(float x) { return uBreeze.y * (${LOW} + ${SWELL} * sin(x * ${CLOSE} - uBreeze.x)); }
`;

export default class Breeze {
  constructor(random = Math.random) {
    this.random = random;
    this.reset();
  }

  /** Still air, from which it gets up slowly: to the right first (the way the hat has to go, from the S), or as `dir` has it. */
  reset(dir = 1) {
    this.dir = dir;
    this.flow = 0;
    this.phase = 0;
    this.left = BREEZE.steady + this.random() * BREEZE.more;
  }

  step(dt) {
    this.left -= dt;
    if (this.left < 0) { this.dir = -this.dir; this.left = BREEZE.steady + this.random() * BREEZE.more; }
    // (Slowly away from the one, through nothing, slowly up to the other.)
    this.flow += (this.dir - this.flow) * (1 - Math.exp(-dt * 3 / BREEZE.round));
    this.phase += this.flow * PASS * dt;
  }

  /** The air at `x`: to the right (+) or the left (-), 1 at the hardest. */
  at(x) { return this.flow * (LOW + SWELL * Math.sin(x * CLOSE - this.phase)); }
}
