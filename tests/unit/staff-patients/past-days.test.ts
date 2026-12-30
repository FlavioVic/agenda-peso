import { expect, test } from "vitest";
import type { MeasureSeries, PatientVisit, StaffAppointment } from "@/application/contracts";
import { measureText } from "@/features/staff/patients/measure-text";
import { pastYears } from "@/features/staff/patients/past-days";

const visit = (id: string, day: string, status: StaffAppointment["status"] = "completed"): PatientVisit => ({
  appointment: {
    id,
    patient: { id: "lia", name: "Lia", phone: "11900000001" },
    kind: "return",
    mode: "in_person",
    day,
    start: 600,
    end: 630,
    status,
    intake: "not_started",
    meetingUrl: null,
    saidComing: false,
  },
  intakes: [],
  note: null,
  agreement: [],
});
const weight = (...days: string[]): MeasureSeries => ({
  id: "weight",
  label: "Peso",
  unit: "kg",
  decimals: 1,
  min: 25,
  max: 400,
  points: days.map((day, index) => ({ id: `m${index}`, day, value: 70 + index, method: null })),
});
const summary = (years: ReturnType<typeof pastYears>) =>
  years.map(({ year, days }) => [year, ...days.map(({ key, measures }) => `${key}: ${measures.length}`)]);

test("consultas e medidas numa linha só, por ano, do mais novo para o mais velho", () => {
  const visits = [visit("c", "2027-01-05"), visit("b", "2026-12-01"), visit("a", "2026-06-03")];
  const years = pastYears({ visits, measures: [weight("2026-06-03", "2026-09-10", "2027-01-05")] });
  expect(summary(years)).toEqual([
    ["2027", "c: 1"],
    ["2026", "b: 0", "2026-09-10: 1", "a: 1"],
  ]);
});

test("a medida é da consulta que aconteceu, e não da que faltou no mesmo dia", () => {
  const day = "2026-06-03";
  const visits = [visit("faltou", day, "no_show"), visit("veio", day)];
  expect(summary(pastYears({ visits, measures: [weight(day)] }))).toEqual([["2026", "faltou: 0", "veio: 1"]]);
  const onlyMissed = pastYears({ visits: visits.slice(0, 1), measures: [weight(day)] });
  expect(summary(onlyMissed)).toEqual([["2026", "faltou: 0", `${day}: 1`]]);
});

test("nada ainda", () => expect(pastYears({ visits: [], measures: [weight()] })).toEqual([]));

test("o número leva sempre as casas da medida", () => {
  expect(measureText(91, { unit: "kg", decimals: 1 })).toBe("91,0\u00a0kg");
  expect(measureText(27.9, { unit: "%", decimals: 1 })).toBe("27,9%");
});
