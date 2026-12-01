// Emberfall Vale — deterministic randomness. One clear job: every die roll in
// the game comes from a seeded generator, so the same seed always grows the
// same vale and the screenshot scenes are reproducible.

/** Mulberry32: a small, fast seeded PRNG with a clean 32-bit state. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Whole number in [min, max] from the generator. */
export function intBetween(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

/** Real number in [min, max) from the generator. */
export function floatBetween(rng, min, max) {
  return min + rng() * (max - min);
}

/** One element of an array, picked by the generator. */
export function pick(rng, list) {
  return list[Math.floor(rng() * list.length)];
}

/** Clamp a number into [min, max]. */
export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

/** Smooth step from 0 to 1 as t crosses [from, to]. */
export function smoothstep(from, to, t) {
  const x = clamp((t - from) / (to - from), 0, 1);
  return x * x * (3 - 2 * x);
}

/** Shortest signed angular difference from `a` to `b`, in radians. */
export function angleDifference(a, b) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}
