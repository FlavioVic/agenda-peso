import { beforeAll, describe, expect, test } from "vitest";
import type { SettingsInput, StaffGateway } from "@/application/contracts";
import { settings as words } from "@/content/settings";
import {
  draftOf,
  inputOf,
  isSame,
  lineOf,
  nextPeriod,
  readHours,
  sayInvalid,
  type SettingsDraft,
  withCurrent,
} from "@/features/staff/settings/settings-draft";
import { openClinic } from "./clinic";

let gateway: StaffGateway;
let base: SettingsInput;
beforeAll(async () => {
  ({ gateway } = await openClinic("2027-01-12T12:10:00.000Z"));
  base = await gateway.settings();
});

/** Muda o rascunho e tenta gravar pelo caso de uso de verdade. */
const save = (change: (draft: SettingsDraft) => void) => {
  const draft = draftOf(base);
  change(draft);
  return gateway.saveSettings(inputOf(draft));
};

test("abrir e não mexer não é mudança", () => {
  expect(isSame(inputOf(draftOf(base)), base)).toBe(true);
});

describe("recusado no campo certo, com a frase dele", () => {
  const tuesday = 2;
  test.each([
    [
      "fim antes do começo",
      "weekHours.2.0",
      "weekHours.2",
      (d: SettingsDraft) => (d.weekHours[tuesday]![0] = { id: 0, start: 720, end: 480 }),
    ],
    [
      "períodos que se cruzam",
      "weekHours.2.1",
      "weekHours.2",
      (d: SettingsDraft) => (d.weekHours[tuesday]![1] = { id: 1, start: 660, end: 900 }),
    ],
    [
      "o que não é hora",
      "weekHours.2.0",
      "weekHours.2",
      (d: SettingsDraft) => (d.weekHours[tuesday]![0] = { id: 0, start: null, end: 720 }),
    ],
    [
      "nenhum jeito de atender",
      "kinds.first.modes",
      "kinds.first",
      (d: SettingsDraft) => (d.rules.kinds = { ...d.rules.kinds, first: { durationMinutes: 60, modes: [] } }),
    ],
    ["intervalo negativo", "bufferMinutes", "bufferMinutes", (d: SettingsDraft) => (d.rules.bufferMinutes = -5)],
    ["link que não é https", "meetingUrl", null, (d: SettingsDraft) => (d.practice.meetingUrl = "javascript:alert(1)")],
    ["nome vazio", "professionalName", null, (d: SettingsDraft) => (d.practice.professionalName = " ")],
  ])("%s", async (_, fieldId, line, change) => {
    const result = await save((draft) => void change(draft));
    expect(result).toMatchObject({ ok: false, error: "invalid", fieldId });
    expect(lineOf(fieldId)).toBe(line);
    const name = fieldId.split(".").at(-1)!;
    const expected = fieldId.startsWith("weekHours")
      ? words.invalid.weekHours
      : name in words.invalid
        ? words.invalid[name as keyof typeof words.invalid]
        : words.invalid.practice;
    expect(sayInvalid(fieldId)).toBe(expected);
  });
});

test("fechar um dia avisa quem fica de fora, e a consulta continua marcada", async () => {
  const draft = draftOf(base);
  draft.weekHours = draft.weekHours.map(() => []);
  const input = inputOf(draft);
  const reached = await gateway.previewSettings(input);
  expect(reached.length).toBeGreaterThan(0);
  expect((await gateway.saveSettings(input)).ok).toBe(true);
  const kept = await Promise.all(reached.map(({ id }) => gateway.visit(id)));
  expect(kept.map((visit) => visit?.appointment.status)).toEqual(reached.map(() => "confirmed"));
});

describe("períodos", () => {
  const morning = { id: 0, start: 480, end: 720 };
  const afternoon = { id: 1, start: 780, end: 1080 };

  test("a linha lê na ordem do dia", () => {
    expect(readHours([afternoon, morning])).toBe("8h às 12h e 13h às 18h");
    expect(readHours([])).toBe(words.hours.closed);
  });

  test("outro período vem pronto, uma hora depois, e nunca passa da meia-noite", () => {
    expect(nextPeriod([])).toEqual(morning);
    expect(nextPeriod([morning])).toEqual({ id: 1, start: 780, end: 1020 });
    expect(nextPeriod([{ id: 4, start: 1200, end: 1320 }])).toEqual({ id: 5, start: 1380, end: 1440 });
    expect(nextPeriod([{ id: 0, start: 1200, end: 1410 }])).toEqual({ id: 1, start: null, end: null });
  });
});

test("o valor que já vale aparece entre as escolhas prontas, no lugar dele", () => {
  expect(withCurrent([30, 60], 55)).toEqual([30, 55, 60]);
  expect(withCurrent([30, 60], 30)).toEqual([30, 60]);
});
