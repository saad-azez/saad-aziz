import { clamp } from '../../lib/math.js';
import { WEAR_FINE } from '../wear.glsl.js';
import { ROPE_WIND } from '../hero/ropeWind.glsl.js';

/**
 * The rope leaving one place and coming in another, and the hat leaving with it (hero/Props), as the ring of reviews
 * comes and goes (webgl/wear.glsl). A pure function of the scroll: reversing the wheel puts back exactly what it took.
 */
const smoother = value => { const t = clamp(value); return t * t * t * (t * (t * 6 - 15) + 10); };

/** `erase`: how much of it is worn away where it was; `reveal`: how much is there where it is going. */
export function ropeTransition(progress, reduced = false) {
  const p = clamp(progress);
  if (reduced) return { erase: p, reveal: p };
  return { erase: smoother(p / .78), reveal: smoother((p - .2) / .78) };
}

// Laid across the copy (turned a quarter turn, so its x is the screen's up), the rope sags: a little of itself
// (uDroop, px at its middle), and under the coin's weight to a point where the coin stands (uLoad px, at uLoadS
// along it), straight from each end, as a rope does under a load; let go of (uLoose 1), it is a curve, with no point
// to it. The stage's sagAt is the same sum.
const ROPE_SAG = /* glsl */ `
uniform float uLoad, uLoadS, uDroop, uLoose;
float ropeSag(float s) {
  float c = clamp(uLoadS, .02, .98);
  float v = min(s / c, (1.0 - s) / (1.0 - c));
  return uLoad * v * (1.0 + uLoose * (1.0 - v)) + uDroop * 4.0 * s * (1.0 - s);
}
`;

/** The rope, on the word (uRail 0) or straight (1). `vWear`: where on it, in px (uPx: a unit's, on the word). */
export const DISSOLVE_VERTEX = /* glsl */ `
uniform float uRail, uSpan, uScale, uOutline, uPx;
uniform float uDip, uDipS, uDipW;
${ROPE_SAG}
${ROPE_WIND}
attribute float aAlong, aS, aHair;
attribute vec2 aRoll;
attribute vec3 aNormalLocal;
varying float vAlong, vS, vHair;
varying vec2 vRoll, vWear;
varying vec3 vNormal;
void main() {
  vAlong = aAlong; vS = aS; vHair = aHair; vRoll = aRoll;
  vec3 n = normal;
  vec3 p = position;
  if (uRail > .5) {
    vWear = vec2(aRoll.x * uScale, aAlong * uSpan) * ${WEAR_FINE.toFixed(3)};
    n = normalize(vec3(aNormalLocal.y, -aNormalLocal.x, aNormalLocal.z));
    p = vec3(aRoll.x * uScale - ropeSag(aAlong), -aAlong * uSpan, aRoll.y * uScale);
  } else {
    vWear = position.xy * uPx;
    p = blowRope(p, aAlong, aS - uDipS);
    p.y -= uDip * exp(-pow((aS - uDipS) / max(uDipW, .001), 2.0));
  }
  p += n * uOutline;
  vNormal = normalize(normalMatrix * n);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}
`;

/**
 * A rope longer than a pane of the ring goes as the ring does, one stretch of it after another (uStagger, as
 * ReviewRing's `stagger`, though with no gaps between them); one no longer goes as a pane.
 */
export const ROPE_WEAR = /* glsl */ `
uniform float uDissolve, uStagger;
varying vec2 vWear;
vec4 wornRope(vec3 colour, float along) {
  float reveal = clamp((1.0 - uDissolve - along * uStagger) / (1.0 - uStagger), 0.0, 1.0);
  if (reveal <= 0.0) discard;
  return wearSolid(colour, vWear, uStagger > 0.0 ? .5 : along, 11.0, reveal);
}
`;
