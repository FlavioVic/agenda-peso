import { expect, test } from "vitest";
import { answersIn, forgetHidden, merge, problemsIn, toTyped, write, writeDate } from "@/features/intake/typed";
import { partsOf } from "@/features/ui";

const context = { mode: "online", today: "2027-03-10" } as const;

test("data pela metade é resposta que falta; data que não existe é resposta errada", () => {
  const birth = (day: string, month: string, year: string) => {
    const typed = write({}, "birthDate", writeDate({ day, month, year }));
    return problemsIn("birth", typed, context).find(({ fieldId }) => fieldId === "birthDate")?.reason;
  };
  expect(birth("12", "", "")).toBe("missing");
  expect(birth("31", "02", "1980")).toBe("invalid");
  expect(birth("12", "3", "80")).toBe("invalid");
  expect(birth("12", "3", "1980")).toBeUndefined();
});

test("a data volta para os campos como foi escrita, sem ganhar zero no meio da escrita", () => {
  const parts = { day: "1", month: "3", year: "1980" };
  expect(partsOf(writeDate(parts))).toEqual(parts);
  expect(writeDate({ day: "", month: "", year: "" })).toBe("");
});

test("peso vai e volta com vírgula", () => {
  const typed = toTyped({ weight: "71.4" });
  expect(typed.weight).toBe("71,4");
  expect(answersIn(typed, context)).toEqual({ weight: "71.4" });
});

test("o que se escondeu não é mandado, mas só some da tela quando a pessoa sai dela", () => {
  const typed = { takesMedication: "no", medications: "Losartana", goals: ["health"] };
  expect(answersIn(typed, context)).toEqual({ takesMedication: "no", goals: ["health"] });
  expect(forgetHidden("medication", typed, context)).toEqual({ takesMedication: "no", goals: ["health"] });
});

test("esvaziar um campo é não responder", () => {
  expect(write({ message: "oi" }, "message", "")).toEqual({});
});

test("dois aparelhos: fica o que mudou em cada um, e texto escrito nos dois se junta", () => {
  const common = { goals: ["health"], sleep: "good", dislikes: "Fígado" };
  const theirs = { goals: ["health", "energy"], sleep: "good", dislikes: "Fígado", message: "Vou de ônibus" };
  const mine = { goals: ["health"], sleep: "poor", dislikes: "Fígado", message: "Levo os exames" };
  expect(merge(common, theirs, mine)).toEqual({
    goals: ["health", "energy"],
    sleep: "poor",
    dislikes: "Fígado",
    message: "Vou de ônibus, Levo os exames",
  });
});

test("o que o outro aparelho apagou não volta", () => {
  expect(merge({ sleep: "good" }, {}, { sleep: "good" })).toEqual({});
});
