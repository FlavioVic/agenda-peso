import type { Period } from "./types";

export const overlaps = (a: Period, b: Period) => a.start < b.end && b.start < a.end;

/** O que sobra de `periods` depois de tirar cada um dos `cuts`. */
export const subtract = (periods: Period[], cuts: Period[]): Period[] =>
  cuts.reduce<Period[]>(
    (rest, cut) =>
      rest.flatMap((period) =>
        overlaps(period, cut)
          ? [
              { start: period.start, end: cut.start },
              { start: cut.end, end: period.end },
            ].filter(({ start, end }) => start < end)
          : [period],
      ),
    periods,
  );
