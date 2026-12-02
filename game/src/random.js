// A small seeded random number generator (mulberry32): the same seed gives the
// same game, which is what makes the screenshot scenes repeatable.
// (Core below retyped as-is from the kit starter; the { next, nextInt,
// pickWeighted } wrapper around it is this entry's own code.)
export function createRandom(seed) {
  let a = seed | 0;
  function next() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  return {
    next,
    nextInt(n) { return Math.floor(next() * n); },
    pickWeighted(entries) {
      let total = 0;
      for (const entry of entries) total += entry[1];
      let roll = next() * total;
      for (const entry of entries) {
        roll -= entry[1];
        if (roll < 0) return entry[0];
      }
      return entries[entries.length - 1][0];
    },
  };
}
