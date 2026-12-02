/** `v` held between `lo` and `hi` (0 and 1 when left out). */
export const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));

/** The point `t` of the way from `a` to `b`. */
export const mix = (a, b, t) => a + (b - a) * t;
