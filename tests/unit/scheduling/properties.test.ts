import { describe, expect, it } from "vitest";
import { type Agenda, type Booked, scheduleOn } from "@/domain/scheduling/agenda";
import { patientDays, staffDays } from "@/domain/scheduling/availability";
import { fitIn } from "@/domain/scheduling/fit-in";
import { addDays, addMinutes, instantOf, weekdayOf } from "@/domain/scheduling/time";
import { APPOINTMENT_STATUSES, type Day, type Instant, type Period } from "@/domain/scheduling/types";
import { createRandom, type Random } from "./random";
import { agenda, at, block, booked } from "./sample";

const AGENDAS = 2_000;
const FROM = "2026-12-28";
const DAYS = 7;

function randomHours(random: Random): Period[] {
  if (random.chance(0.15)) return [];
  const start = random.integer(at(6), at(10));
  const end = start + random.integer(30, 300);
  if (random.chance(0.4)) return [{ start, end }];
  const again = end + random.integer(1, 120);
  return [
    { start, end },
    { start: again, end: Math.min(1440, again + random.integer(20, 360)) },
  ];
}

function randomAgenda(random: Random): Agenda {
  const day = () => addDays(FROM, random.integer(0, DAYS - 1));
  return agenda({
    rules: {
      weekHours: Array.from({ length: 7 }, () => randomHours(random)),
      bufferMinutes: random.pick([0, 0, 5, 10, 15, 30]),
      noticeMinutes: random.pick([0, 120, 1440, 2880]),
      horizonDays: random.integer(1, DAYS),
      closesOnHolidays: random.chance(0.7),
    },
    appointments: random.list(25, (index): Booked => {
      const start = random.integer(at(6), at(19));
      const status = random.chance(0.6) ? "confirmed" : random.pick(APPOINTMENT_STATUSES);
      return booked(day(), start, start + random.integer(15, 100), { id: `c${index}`, status });
    }),
    blocks: random.list(4, () => {
      const fromDay = day();
      const start = random.chance(0.4) ? 0 : random.integer(0, at(18));
      const end = start === 0 ? 1440 : start + random.integer(10, 300);
      const source = random.pick(["manual", "holiday"] as const);
      return block(fromDay, { toDay: addDays(fromDay, random.integer(0, 3)), start, end, source });
    }),
  });
}

/** A conta mais boba possível, minuto a minuto, para conferir a outra sem repetir a mesma ideia. */
function minutesFor({ rules, appointments, blocks }: Agenda, day: Day, ignoreId?: string) {
  const open = new Array<boolean>(1440).fill(false);
  const paint = ({ start, end }: Period, value: boolean) => {
    for (let minute = Math.max(0, start); minute < Math.min(1440, end); minute++) open[minute] = value;
  };
  rules.weekHours[weekdayOf(day)]?.forEach((period) => paint(period, true));
  for (const item of blocks) {
    const ignored = item.source === "holiday" && !rules.closesOnHolidays;
    if (!ignored && item.fromDay <= day && day <= item.toDay) paint(item, false);
  }
  for (const item of appointments) {
    if (item.day !== day || item.status === "cancelled" || item.id === ignoreId) continue;
    paint({ start: item.start - rules.bufferMinutes, end: item.end + rules.bufferMinutes }, false);
  }
  return open;
}

/** Os começos da grade em que uma consulta caberia, sem olhar mais nada. */
const gridFor = ({ rules }: Agenda, day: Day, duration: number) =>
  (rules.weekHours[weekdayOf(day)] ?? []).flatMap(({ start, end }) =>
    Array.from({ length: Math.floor((end - start) / 30) + 1 }, (_, step) => start + step * 30).filter(
      (option) => option + duration <= end,
    ),
  );

/** Quantos minutos do dia já passaram. Nenhum dia sorteado tem mudança de fuso. */
const elapsed = (day: Day, now: Instant) => (Date.parse(now) - Date.parse(instantOf({ day, start: 0 }))) / 60_000;

describe(`em ${AGENDAS} agendas sorteadas`, () => {
  it("nenhum horário livre cruza consulta, folga, bloqueio ou fim do expediente, e nenhum da grade se perde", () => {
    const random = createRandom(2027);
    const failures: object[] = [];
    let offered = 0;
    for (let round = 0; round < AGENDAS; round++) {
      const current = randomAgenda(random);
      const duration = random.pick([20, 30, 45, 50, 60, 90]);
      const ignoreId = random.chance(0.3) ? "c0" : undefined;
      const now = instantOf({ day: addDays(FROM, random.integer(-2, 3)), start: random.integer(0, 1439) });
      const search = { now, duration, from: FROM, days: DAYS, ...(ignoreId && { ignoreId }) };
      const days = new Map(staffDays(current, search).map(({ day, starts }) => [day, starts]));

      for (let offset = 0; offset < DAYS; offset++) {
        const day = addDays(FROM, offset);
        const open = minutesFor(current, day, ignoreId);
        const passed = elapsed(day, now);
        const fits = (start: number) =>
          start > passed && start + duration <= 1440 && open.slice(start, start + duration).every(Boolean);
        const starts = days.get(day) ?? [];
        offered += starts.length;
        const wrong = starts.filter((start) => !fits(start));
        const missing = gridFor(current, day, duration).filter((start) => fits(start) && !starts.includes(start));
        const isSorted = starts.every((start, index) => index === 0 || start > (starts[index - 1] ?? 0));
        if (wrong.length > 0 || missing.length > 0 || !isSorted) failures.push({ round, day, starts, wrong, missing });
      }
    }
    expect(failures).toEqual([]);
    expect(offered).toBeGreaterThan(AGENDAS * 10);
  });

  it("o paciente só vê hora que o painel também vê, depois da antecedência e dentro da janela", () => {
    const random = createRandom(42);
    const failures: object[] = [];
    let offered = 0;
    for (let round = 0; round < AGENDAS; round++) {
      const current = randomAgenda(random);
      const now = instantOf({ day: FROM, start: random.integer(0, 1439) });
      const search = { now, duration: 30 };
      const staff = new Map(
        staffDays(current, { ...search, from: FROM, days: 9 }).map(({ day, starts }) => [day, starts]),
      );
      const limit = addMinutes(now, current.rules.noticeMinutes);
      for (const { day, starts } of patientDays(current, search)) {
        offered += starts.length;
        const passed = elapsed(day, limit);
        const isInside = day <= addDays(FROM, current.rules.horizonDays);
        const isRight = starts.every((start) => start >= passed && staff.get(day)?.includes(start));
        if (starts.length === 0 || !isInside || !isRight) failures.push({ round, day, starts });
      }
    }
    expect(failures).toEqual([]);
    expect(offered).toBeGreaterThan(AGENDAS * 10);
  });

  it("horário livre nunca é um encaixe que atravessa alguma coisa", () => {
    const random = createRandom(7);
    const failures: object[] = [];
    for (let round = 0; round < AGENDAS; round++) {
      const current = randomAgenda(random);
      const now = instantOf({ day: FROM, start: 0 });
      for (const { day, starts } of staffDays(current, { now, duration: 30, from: FROM, days: DAYS })) {
        const schedule = scheduleOn(current, day);
        for (const start of starts) {
          const { collides, crosses } = fitIn(schedule, { start, end: start + 30 }, current.rules.bufferMinutes);
          if (collides || crosses.length > 0) failures.push({ round, day, start, collides, crosses });
        }
      }
    }
    expect(failures).toEqual([]);
  });
});
