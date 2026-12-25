import { describe, expect, test } from "vitest";
import { afternoonOf, type BlockDraft, isBackwards, readBlock } from "@/features/staff/agenda/block-draft";
import { partsOf } from "@/features/ui/date-parts";

const now = { day: "2027-01-12", start: 550 };
const today = { day: now.day, hours: [{ start: 780, end: 1200 }], items: [], blocks: [] };
const draft = (change: Partial<BlockDraft>): BlockDraft => ({
  ...{ quick: "other", from: partsOf(now.day), to: partsOf(now.day), isWholeDay: true, start: null, end: null },
  ...{ reason: " Congresso " },
  ...change,
});

describe("atalhos", () => {
  test("hoje à tarde vai do meio-dia até ele fechar", () => {
    expect(readBlock(draft({ quick: "afternoon" }), now, today)).toEqual({
      ...{ fromDay: now.day, toDay: now.day, start: 720, end: 1200, reason: "Congresso", keepAppointments: false },
    });
  });

  test("pedido no meio da tarde, vale de agora em diante; à noite, não existe mais", () => {
    expect(afternoonOf({ day: now.day, start: 905 }, today)).toEqual({ start: 905, end: 1200 });
    expect(afternoonOf({ day: now.day, start: 1260 }, today)).toBeNull();
  });

  test("amanhã é o dia inteiro de amanhã, também na virada do mês", () => {
    const block = readBlock(draft({ quick: "tomorrow" }), { day: "2027-01-31", start: 600 }, today);
    expect(block).toMatchObject({ fromDay: "2027-02-01", toDay: "2027-02-01", start: 0, end: 1440 });
  });
});

describe("outro período", () => {
  test("espera as duas horas quando não é o dia inteiro, sem reclamar antes", () => {
    const half = draft({ isWholeDay: false, start: 600 });
    expect(readBlock(half, now, today)).toBeNull();
    expect(isBackwards(half)).toBe(false);
  });

  test.each([
    ["hora", { isWholeDay: false, start: 660, end: 600 }],
    ["dia", { to: partsOf("2027-01-10") }],
  ])("%s ao contrário não grava e diz por quê", (_, change) => {
    expect(readBlock(draft(change), now, today)).toBeNull();
    expect(isBackwards(draft(change))).toBe(true);
  });
});
