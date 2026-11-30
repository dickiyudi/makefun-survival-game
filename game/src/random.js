// A small seeded random generator (mulberry32) so a world, a weather pattern and a
// screenshot scene are the same every time the same seed is given. The game never calls
// Math.random in its simulation: only this generator, seeded once per world.

export function createRandom(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** An integer in [min, max] from the generator. */
export function intBetween(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

/** Pick one entry of an array. */
export function pick(rng, list) {
  return list[Math.floor(rng() * list.length)];
}

/** A value in [min, max) from the generator. */
export function range(rng, min, max) {
  return min + rng() * (max - min);
}
