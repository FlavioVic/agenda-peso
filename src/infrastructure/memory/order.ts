import type { Slot } from "@/domain/scheduling/types";

const compare = <Value extends string | number>(a: Value, b: Value) => (a < b ? -1 : a > b ? 1 : 0);

export const bySlot = (a: Slot, b: Slot) => compare(a.day, b.day) || compare(a.start, b.start);

export const oldestFirst =
  <Row>(value: (row: Row) => string) =>
  (a: Row, b: Row) =>
    compare(value(a), value(b));

/** As linhas chegam na ordem em que foram gravadas. No mesmo instante, a gravada por último é a mais nova. */
export const newestFirst = <Row>(rows: Row[], value: (row: Row) => string): Row[] =>
  rows.toReversed().sort((a, b) => compare(value(b), value(a)));
