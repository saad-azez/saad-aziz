import { BREEZE_AT } from './breeze.js';

/**
 * The rope in the wind (Wind): a slow ripple along it, and its two hanging ends swung (uSway), each the more the nearer
 * its tip. uTails: how much of the rope each end is. Still wherever the i stands on it.
 */
export const ROPE_WIND = /* glsl */ `
${BREEZE_AT}
uniform vec2 uSway, uTails;
vec3 blowRope(vec3 p, float along, float fromSeat) {
  if (uTails.x <= 0.0) return p;
  float a = clamp(1.0 - along / uTails.x, 0.0, 1.0), b = clamp(1.0 - (1.0 - along) / uTails.y, 0.0, 1.0);
  p.x += uSway.x * a * a + uSway.y * b * b;
  p.y += (uSway.x * uSway.x * a * a * a + uSway.y * uSway.y * b * b * b) / 34.0;
  float rest = (1.0 - max(a, b)) * smoothstep(9.0, 22.0, abs(fromSeat));
  p.y += sin(along * 44.0 - uBreeze.x * 2.0) * abs(breezeAt(p.x)) * .5 * rest;
  return p;
}
`;
