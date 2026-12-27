import { describe, expect, test } from "vitest";
import { isFullName, patientKey } from "@/domain/patient/name";
import { normalizeMeasure } from "@/domain/patient/measures";
import { parsePhone } from "@/domain/patient/phone";
import { alertsFor } from "@/domain/intake/alerts";
import { evidenceFrom } from "@/domain/intake/evidence";
import { cleanAnswers, parseAnswers } from "@/domain/intake/validation";
import { blocksOn, hoursOn } from "@/domain/scheduling/agenda";
import { fitIn } from "@/domain/scheduling/fit-in";
import { openingOn } from "@/domain/scheduling/openings";
import { overlaps } from "@/domain/scheduling/periods";
import { checkRules } from "@/domain/scheduling/rules";
import { addMinutes, compareSlots, daysBetween, instantOf, slotAt } from "@/domain/scheduling/time";
import type { Instant } from "@/domain/scheduling/types";
import { type Clinic, createClinic, type FixtureVisit } from "@/fixtures";

const local = (day: string, time: string) => {
  const [hours, minutes] = time.split(":").map(Number);
  return instantOf({ day, start: hours! * 60 + minutes! });
};

const MOMENTS: [label: string, now: Instant][] = [
  ["quinta, 9h55", local("2026-12-17", "09:55")],
  ["quinta, 3h", local("2026-12-17", "03:00")],
  ["sexta, 18h", local("2026-12-18", "18:00")],
  ["domingo, 15h", local("2026-12-20", "15:00")],
  ["véspera de Natal, 16h", local("2026-12-24", "16:00")],
  ["Natal, 10h", local("2026-12-25", "10:00")],
  ["domingo do prazo, 20h", local("2026-12-27", "20:00")],
  ["31 de dezembro, 11h20", local("2026-12-31", "11:20")],
  ["31 de dezembro, 23h59", local("2026-12-31", "23:59")],
  ["segunda depois do ano novo, 8h", local("2027-01-04", "08:00")],
  ["terça, 19h10", local("2027-03-16", "19:10")],
  ["véspera de feriado, 17h", local("2027-04-20", "17:00")],
];

/** Uma semana inteira, de 10 em 10 minutos, mais um passo torto pelo ano. */
const SWEEP = [
  ...Array.from({ length: 7 * 144 }, (_, index) => addMinutes(local("2027-01-11", "00:00"), index * 10)),
  ...Array.from({ length: 365 }, (_, index) => addMinutes(local("2027-01-01", "00:07"), index * 1433)),
];

/** Onde a consulta está agora, depois de tudo o que aconteceu com ela. */
function current({ appointment, events }: FixtureVisit) {
  const { id, kind, mode, patientId } = appointment;
  let slot = { day: appointment.day, start: appointment.start, end: appointment.end };
  let status = "confirmed";
  for (const event of events) {
    if (event.type === "moved") slot = event.to;
    else status = event.status;
  }
  return { id, kind, mode, patientId, status, ...slot };
}

const isOver = (now: Instant) => (visit: ReturnType<typeof current>) =>
  compareSlots({ day: visit.day, start: visit.end }, slotAt(now)) <= 0;

function nextOf(clinic: Clinic) {
  const [next] = clinic.visits
    .map(current)
    .filter((visit) => visit.status === "confirmed" && !isOver(clinic.now)(visit))
    .sort(compareSlots);
  return next;
}

function problemsOf(clinic: Clinic): string[] {
  const { rules } = clinic.settings;
  const calendar = { rules, blocks: [...clinic.blocks, ...clinic.holidays.flatMap(({ blocks }) => blocks)] };
  const visits = clinic.visits.map(current);
  const problems: string[] = [];
  for (const [index, visit] of visits.entries()) {
    const { crosses } = fitIn(
      { hours: hoursOn(calendar, visit.day), blocks: blocksOn(calendar, visit.day), items: [] },
      visit,
      0,
    );
    if (crosses.length > 0) problems.push(`${visit.day} ${visit.start} atravessa ${crosses.join(" e ")}`);
    if (visits.slice(0, index).some((other) => other.day === visit.day && overlaps(other, visit)))
      problems.push(`${visit.day} ${visit.start} cruza outra`);
    if (visit.end - visit.start !== rules.kinds[visit.kind].durationMinutes)
      problems.push(`${visit.id} com outra duração`);
    const over = isOver(clinic.now)(visit);
    if (!over && ["completed", "no_show"].includes(visit.status)) problems.push(`${visit.id} terminou antes da hora`);
  }
  for (const { appointment, booked, events, intakes, note } of clinic.visits) {
    const steps = [booked.at, ...events.map(({ at }) => at)];
    const written = [...steps, ...intakes.map(({ submittedAt }) => submittedAt), note?.savedAt ?? booked.at];
    if (written.some((at) => at > clinic.now)) problems.push(`${appointment.id} tem algo no futuro`);
    if (steps.some((at, index) => index > 0 && at < steps[index - 1]!))
      problems.push(`${appointment.id} fora de ordem`);
    if (intakes.some(({ submittedAt }) => submittedAt < booked.at))
      problems.push(`${appointment.id} respondeu antes de marcar`);
  }
  return problems;
}

const CLINICS = MOMENTS.flatMap(([label, now]) => [
  [label, createClinic(now)] as const,
  [`${label}, aberto hoje`, createClinic(now, { opensToday: true })] as const,
]);

describe.each(CLINICS)("consultório fictício: %s", (_label, clinic) => {
  const { now } = clinic;
  const visits = clinic.visits.map(current);
  const today = slotAt(now).day;

  test("só o encaixe das 7h sai da agenda normal", () => {
    expect(problemsOf(clinic)).toEqual([expect.stringMatching(/ 420 atravessa hours$/)]);
    expect(checkRules(clinic.settings.rules).ok).toBe(true);
  });

  test("27 pacientes, com três semanas para cada lado, e o que a ordem pediu", () => {
    expect(clinic.patients).toHaveLength(27);
    const days = visits.map(({ day }) => day).sort();
    expect(daysBetween(days[0]!, today)).toBeGreaterThanOrEqual(21);
    expect(daysBetween(today, days.at(-1)!)).toBeGreaterThanOrEqual(17);
    const count = (check: (visit: FixtureVisit) => boolean) => clinic.visits.filter(check).length;
    expect(count(({ intakes }) => intakes.length > 0)).toBe(11);
    expect(count(({ draft }) => draft !== null)).toBe(3);
    expect(
      count(
        ({ events, note }) => note !== null && events.some((event) => "status" in event && event.status === "no_show"),
      ),
    ).toBe(1);
    const cancelled = clinic.visits.flatMap(({ events }) =>
      events.flatMap((event) => (event.type === "status" && event.status === "cancelled" ? event.by : [])),
    );
    expect(cancelled.sort()).toEqual(["patient", "professional"]);
    expect(clinic.blocks).toHaveLength(2);

    const unresolved = visits.filter((visit) => visit.status === "confirmed" && isOver(now)(visit));
    expect(unresolved).toHaveLength(2);
    expect(unresolved.every(({ day }) => day === clinic.recentWorkdays[0])).toBe(true);

    const upcomingReturns = visits.filter(
      ({ kind, status, patientId, ...visit }) =>
        kind === "return" &&
        status === "confirmed" &&
        !isOver(now)({ kind, status, patientId, ...visit }) &&
        clinic.visits.some(({ appointment, intakes }) => appointment.patientId === patientId && intakes.length > 0),
    );
    expect(upcomingReturns).toHaveLength(4);
  });

  test("medidas de 7 pessoas, com método e dentro dos limites", () => {
    const series = new Map<string, number>();
    for (const { patientId, measureId } of clinic.measurements) {
      const key = `${patientId} ${measureId}`;
      series.set(key, (series.get(key) ?? 0) + 1);
    }
    expect(new Set(clinic.measurements.map(({ patientId }) => patientId)).size).toBe(7);
    for (const points of series.values()) {
      expect(points).toBeGreaterThanOrEqual(3);
      expect(points).toBeLessThanOrEqual(8);
    }
    for (const { measureId, value, method, day } of clinic.measurements) {
      expect(normalizeMeasure({ measureId, value })).toEqual({ measureId, value });
      expect(method).toBeTruthy();
      expect(day <= today).toBe(true);
    }
  });

  test("respostas aceitas pelo domínio sem mudar nada, com peso e altura só no on-line", () => {
    const alerts: string[][] = [];
    for (const { appointment, intakes, draft } of clinic.visits) {
      for (const { answers, submittedAt } of intakes) {
        const context = { mode: appointment.mode, today: slotAt(submittedAt).day };
        expect(parseAnswers(answers, context)).toEqual({ ok: true, value: answers });
        expect("weight" in answers).toBe(appointment.mode === "online");
      }
      if (draft) expect(cleanAnswers(draft.answers, { mode: appointment.mode, today })).toEqual(draft.answers);
      const latest = intakes.at(-1);
      if (latest)
        alerts.push(alertsFor(evidenceFrom(latest.answers, { mode: appointment.mode, today })).map(({ id }) => id));
    }
    expect(alerts.filter((ids) => ids.length === 0)).toHaveLength(3);
    expect(new Set(alerts.flat()).size).toBeGreaterThanOrEqual(8);
  });
});

describe("em qualquer hora", () => {
  const clinics = SWEEP.map((now) => createClinic(now));

  test("a agenda é válida e a próxima existe", () => {
    const broken = clinics.flatMap((clinic) => {
      const problems = problemsOf(clinic).filter((problem) => !problem.endsWith("420 atravessa hours"));
      if (!nextOf(clinic)) problems.push("sem próxima");
      return problems.length > 0 ? [`${clinic.now}: ${problems.join("; ")}`] : [];
    });
    expect(broken).toEqual([]);
  });

  test("no expediente, a próxima é daqui a 40 a 70 minutos; fora dele, a primeira do próximo dia de atendimento", () => {
    const wrong = clinics.filter((clinic) => {
      const { day, start } = slotAt(clinic.now);
      const next = nextOf(clinic)!;
      const hours = hoursOn({ rules: clinic.settings.rules, blocks: [] }, next.day);
      if (next.day !== day) return next.start !== hours[0]!.start;
      const wait = next.start - start;
      return !(40 <= wait && wait <= 70) && !(start < hours[0]!.start && next.start === hours[0]!.start);
    });
    expect(wrong.map(({ now }) => now)).toEqual([]);
  });

  test("em parte das vezes a próxima é retorno, e sempre há o que ler antes", () => {
    const kinds = clinics.map((clinic) => nextOf(clinic)!.kind);
    const returns = kinds.filter((kind) => kind === "return").length / kinds.length;
    expect(returns).toBeGreaterThan(0.3);
    expect(returns).toBeLessThan(0.8);
    for (const clinic of clinics) {
      const next = nextOf(clinic)!;
      expect(
        clinic.visits.some(
          ({ appointment, intakes }) => appointment.patientId === next.patientId && intakes.length > 0,
        ),
      ).toBe(true);
    }
  });
});

test("aberto hoje, fim de semana e feriado têm consulta em qualquer hora, e dia que já abre não muda", () => {
  const closed = SWEEP.filter((now) => {
    const { settings, holidays } = createClinic(now);
    const calendar = { rules: settings.rules, blocks: holidays.flatMap(({ blocks }) => blocks) };
    return openingOn(calendar, slotAt(now).day) === null;
  });
  expect(closed.length).toBeGreaterThan(300);
  const opened = closed.map((now) => createClinic(now, { opensToday: true }));
  const broken = opened.flatMap((clinic) => {
    const problems = problemsOf(clinic).filter((problem) => !problem.endsWith("420 atravessa hours"));
    const { day } = slotAt(clinic.now);
    if (clinic.visits.map(current).filter((visit) => visit.day === day).length < 3) problems.push("dia vazio");
    if (!nextOf(clinic)) problems.push("sem próxima");
    return problems.length > 0 ? [`${clinic.now}: ${problems.join("; ")}`] : [];
  });
  expect(broken).toEqual([]);
  const workday = local("2027-03-16", "10:05");
  expect(createClinic(workday, { opensToday: true })).toEqual(createClinic(workday));
}, 20_000);

test("telefones só na faixa inventada, com duas pessoas no mesmo", () => {
  const { patients } = createClinic(MOMENTS[0]![1]);
  for (const { name, phone, key } of patients) {
    expect(phone).toMatch(/^119000000\d\d$/);
    expect(parsePhone(phone)).toBe(phone);
    expect(isFullName(name)).toBe(true);
    expect(key).toBe(patientKey(name, phone));
  }
  expect(new Set(patients.map(({ phone }) => phone)).size).toBe(26);
  expect(new Set(patients.map(({ key }) => key)).size).toBe(27);
});
