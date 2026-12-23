/**
 * How things come and go on this page: worn into being, and worn away again, where they are. The ring of reviews round
 * the coin (stage/ReviewRing), the hero's rope and the scrollbar it becomes (stage/RopeScrollbar) and the straw hat
 * (hero/Props) all share this. A torn, contoured edge runs across the thing, burning in the accent, with loose flecks
 * just ahead of it; the thing itself holds still. Only `reveal` (0 → 1) moves it, so it is the same backwards.
 *
 * `p` is where on it (px), `along` how far across it (0 → 1: worn in from 0, and away from 1), `seed` sets the grain.
 */
/* (The ring's panes are drawn this much smaller than they are laid out: so `p` is, for the rest, to be as fine as theirs.) */
export const WEAR_FINE = 1 / .74;

export const WEAR = /* glsl */ `
float dissolveHash(vec3 p) {
  p = fract(p * 0.3183099 + vec3(.1, .2, .3));
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float dissolveNoise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(dissolveHash(i), dissolveHash(i + vec3(1,0,0)), f.x),
    mix(dissolveHash(i + vec3(0,1,0)), dissolveHash(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(dissolveHash(i + vec3(0,0,1)), dissolveHash(i + vec3(1,0,1)), f.x),
    mix(dissolveHash(i + vec3(0,1,1)), dissolveHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
// A domain-warped grain, worn in from one side, so the edge runs across torn and contoured.
float wearField(vec2 p, float along, float seed) {
  vec3 c = vec3(p / 22.0, seed);
  vec3 q = c + 1.8 * vec3(dissolveNoise(c * .45), dissolveNoise(c * .45 + 7.3), dissolveNoise(c * .45 + 19.1));
  float grain = .58 * dissolveNoise(q) + .28 * dissolveNoise(q * 2.1) + .14 * dissolveNoise(q * 5.7);
  return clamp((.42 * along + .58 * grain - .18) / .64, .002, .998);
}
// There where the cut has passed (worn), a burning edge at it (burn), and flecks loose just ahead of it (loose).
void wear(vec2 p, float along, float seed, float reveal, out float worn, out float burn, out float loose) {
  float behind = mix(-.12, 1.12, reveal) - wearField(p, along, seed);
  float going = step(.001, reveal) * (1.0 - step(.999, reveal));
  worn = smoothstep(-.012, .012, behind);
  burn = (1.0 - smoothstep(0.0, .07, abs(behind))) * going;
  float fleck = step(.86, dissolveHash(vec3(floor(p / 3.0), seed * 3.1)));
  loose = fleck * (1.0 - smoothstep(0.0, .1, -behind)) * step(behind, 0.0) * going;
}
`;

/** The same, for a solid thing: its colour as worn so far (none of it: discarded). For a material that is `transparent`. */
export const WEAR_SOLID = /* glsl */ `
${WEAR}
uniform vec3 uBurn;
vec4 wearSolid(vec3 colour, vec2 p, float along, float seed, float reveal) {
  if (reveal >= .999) return vec4(colour, 1.0);
  float worn, burn, loose;
  wear(p, along, seed, reveal, worn, burn, loose);
  if (worn + burn + loose <= .002) discard;
  return vec4(mix(colour, uBurn, clamp(burn * .9 + loose, 0.0, 1.0)), max(worn, max(burn * .95, loose * .8)));
}
`;
