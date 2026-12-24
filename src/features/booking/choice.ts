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
import { booking } from "@/content/booking";
import { addDays, compareSlots, weekdayOf } from "@/domain/scheduling/time";
import type { DayOption, HourGroup } from "@/features/ui";

const NOON = 12 * 60;
const EVENING = 18 * 60;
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

export const firstChoice = (options: BookingOptions): Choice =>
  choose(options, { kind: "first", mode: "in_person", day: null, start: null }, {});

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

/**
 * A faixa de dias, do primeiro livre ao último. Dia de atendimento sem vaga fica no lugar dele, apagado; dia da semana
 * em que o consultório nunca abre não aparece.
 */
export function strip(days: readonly DayStarts[]): DayOption[] {
  const [first, last] = [days[0], days.at(-1)];
  if (!first || !last) return [];
  const free = new Set(days.map(({ day }) => day));
  const weekdays = new Set(days.map(({ day }) => weekdayOf(day)));
  const shown: DayOption[] = [];
  for (let day = first.day; day <= last.day; day = addDays(day, 1))
    if (weekdays.has(weekdayOf(day))) shown.push({ day, isFree: free.has(day) });
  return shown;
}

/** Três linhas de horas se leem de uma vez. Daí em diante, "Manhã" e "Tarde" poupam a procura. */
const AT_A_GLANCE = 12;

export function byPeriod(starts: readonly Minutes[]): HourGroup[] {
  if (starts.length <= AT_A_GLANCE) return [{ label: "", starts }];
  const { morning, afternoon, evening } = booking.time.periods;
  return [
    { label: morning, starts: starts.filter((start) => start < NOON) },
    { label: afternoon, starts: starts.filter((start) => start >= NOON && start < EVENING) },
    { label: evening, starts: starts.filter((start) => start >= EVENING) },
  ];
}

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
