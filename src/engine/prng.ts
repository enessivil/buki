export interface SeededRng {
  next(): number;
  range(min: number, max: number): number;
  signed(): number;
  int(min: number, max: number): number;
}

/**
 * Deterministic Mulberry32 PRNG so sender and recipient always render
 * the exact same organic bouquet composition for a given seed.
 */
export function createRng(seed: number): SeededRng {
  let state = (seed >>> 0) || 1337;

  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  return {
    next,
    range(min: number, max: number): number {
      return min + (max - min) * next();
    },
    signed(): number {
      return next() * 2 - 1;
    },
    int(min: number, max: number): number {
      return Math.floor(min + (max - min + 1) * next());
    },
  };
}
