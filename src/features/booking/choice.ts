import type {
  BookingOptions,
  Day,
  DayStarts,
  KindOptions,
  Minutes,
  Mode,
  Slot,
  VisitKind,
} from "@/application/contracts";
import { compareSlots } from "@/domain/scheduling/time";

/** Luz de quem ainda não tem hora nenhuma para escolher. */
const PLAIN_MORNING = 9 * 60;

/** O que a pessoa escolheu até agora. O dia nasce escolhido, a hora não. */
export interface Choice {
  kind: VisitKind;
  mode: Mode;
  day: Day | null;
  start: Minutes | null;
}

export const kindOf = ({ kinds }: BookingOptions, kind: VisitKind): KindOptions | undefined =>
  kinds.find((option) => option.kind === kind) ?? kinds[0];

/**
 * A escolha depois de um toque. O que ainda existe na agenda nova fica: quem troca de dia procurando a mesma hora não
 * escolhe de novo, e quem troca de "Primeira" para "Retorno" não volta ao começo.
 */
export function choose(
  options: BookingOptions,
  before: Choice,
  wish: Partial<Choice>,
  taken: readonly Slot[] = [],
): Choice {
  const wanted = { ...before, ...wish };
  const offer = kindOf(options, wanted.kind);
  if (!offer) return { ...wanted, day: null, start: null };
  const mode = offer.modes.includes(wanted.mode) ? wanted.mode : (offer.modes[0] ?? wanted.mode);
  const open = offer.days.find(({ day }) => day === wanted.day) ?? offer.days.find((day) => isOpen(day, taken));
  const start = open?.day === wanted.day && isFree(open, wanted.start, taken) ? wanted.start : null;
  return { kind: offer.kind, mode, day: open?.day ?? null, start };
}

export const firstChoice = (options: BookingOptions, kind: VisitKind = "first"): Choice =>
  choose(options, { kind, mode: "in_person", day: null, start: null }, {});

export const startsOn = (offer: KindOptions | undefined, day: Day | null) =>
  offer?.days.find((option) => option.day === day)?.starts ?? [];

export const takenOn = (day: Day | null, taken: readonly Slot[]) =>
  taken.filter((slot) => slot.day === day).map(({ start }) => start);

const isFree = ({ day, starts }: DayStarts, start: Minutes | null, taken: readonly Slot[]) =>
  start !== null && starts.includes(start) && !takenOn(day, taken).includes(start);
const isOpen = (day: DayStarts, taken: readonly Slot[]) => day.starts.some((start) => isFree(day, start, taken));

/** A hora da luz: a escolhida ou, antes dela, a primeira livre do dia. */
export const lightOf = ({ start, day }: Choice, offer: KindOptions | undefined, taken: readonly Slot[] = []) =>
  start ?? startsOn(offer, day).find((hour) => !takenOn(day, taken).includes(hour)) ?? PLAIN_MORNING;

/** A agenda de agora, com a hora perdida ainda no lugar: ela aparece apagada, e a pessoa entende o que houve. */
export function withTaken(options: BookingOptions, taken: readonly Slot[]): BookingOptions {
  const put = (days: DayStarts[], { day, start }: Slot): DayStarts[] => {
    const same = days.find((option) => option.day === day);
    if (same?.starts.includes(start)) return days;
    const starts = [...(same?.starts ?? []), start].sort((a, b) => a - b);
    return [...days.filter((option) => option !== same), { day, starts }].sort((a, b) =>
      compareSlots({ day: a.day, start: 0 }, { day: b.day, start: 0 }),
    );
  };
  return {
    ...options,
    kinds: options.kinds.map((offer) => ({ ...offer, days: taken.reduce(put, offer.days) })),
  };
}
