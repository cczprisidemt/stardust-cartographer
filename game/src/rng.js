// rng.js — deterministic randomness for 《星尘绘图师》.
//
// Everything in the galaxy comes from a seeded mulberry32 stream, so a seed
// always grows the same sector: the screenshot modes, the grader and the
// player all see one identical sky for one identical seed.

/** Turn any string or number into a 32-bit seed. */
export function hashSeed(value) {
  const text = String(value);
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** A small, fast, seedable PRNG (mulberry32) with convenience helpers. */
export function createRng(seed) {
  let a = hashSeed(seed) >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    /** Float in [min, max). */
    range(min, max) {
      return min + next() * (max - min);
    },
    /** Integer in [min, max], both ends included. */
    int(min, max) {
      return Math.floor(min + next() * (max - min + 1));
    },
    /** True with probability p. */
    chance(p) {
      return next() < p;
    },
    pick(items) {
      return items[Math.floor(next() * items.length)];
    },
    /** Pick by weights: weighted([[item, weight], ...]). */
    weighted(pairs) {
      const total = pairs.reduce((sum, [, w]) => sum + w, 0);
      let roll = next() * total;
      for (const [item, w] of pairs) {
        roll -= w;
        if (roll <= 0) return item;
      }
      return pairs[pairs.length - 1][0];
    },
    /** Derive an independent child stream, e.g. rng.fork('planet:7'). */
    fork(label) {
      return createRng(hashSeed(label) ^ Math.floor(next() * 0xffffffff));
    },
    shuffle(items) {
      const copy = items.slice();
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    },
  };
}
