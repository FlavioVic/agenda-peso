/** Gerador mulberry32: a mesma semente dá sempre a mesma sequência, então falha de propriedade se repete. */
export function createRandom(seed: number) {
  let state = seed;
  const next = () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296;
  };
  const integer = (min: number, max: number) => min + Math.floor(next() * (max - min + 1));
  return {
    integer,
    chance: (probability: number) => next() < probability,
    pick: <T>(items: readonly T[]) => items[integer(0, items.length - 1)] as T,
    list: <T>(max: number, item: (index: number) => T) => Array.from({ length: integer(0, max) }, (_, i) => item(i)),
  };
}

export type Random = ReturnType<typeof createRandom>;
