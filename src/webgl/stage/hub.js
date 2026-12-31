// The arc the pages turn out of, at the spine of the book.

const sinc = x => (Math.abs(x) < 1e-5 ? 1 - x * x / 6 : Math.sin(x) / x);

/** A point on the hub arc at fraction s (0 at cover A's corner → 1 at cover B's). Stable for a tiny turn. */
export function hubPoint(arc, s, out = [0, 0]) {
  const { alpha, chord, ux, uy, mx, my } = arc;
  const t = s - 0.5;
  const along = chord * t * sinc(alpha * t) / sinc(alpha / 2);
  // Across, to the right of the chord: (cos(alpha t) - cos(alpha/2)) / sin(alpha/2), finite as alpha → 0.
  const across = alpha > 1e-6
    ? chord * 0.5 * (Math.cos(alpha * t) - Math.cos(alpha / 2)) / Math.sin(alpha / 2)
    : 0;
  out[0] = mx + ux * along + uy * across;
  out[1] = my + uy * along - ux * across;
  return out;
}
