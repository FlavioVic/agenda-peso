import { describe, expect, it } from "vitest";
import { tableCells } from "@/domain/intake/table";
import { SCREEN_IDS } from "@/domain/intake/types";
import { answersWith, minimal } from "./sample";

describe("o que a resposta põe na mesa", () => {
  it("a primeira escolha de objetivo põe uma fruta, a segunda põe outra, e para aí", () => {
    const cells = (...goals: string[]) => tableCells("goals", { goals });
    expect(tableCells("goals", {})).toEqual([]);
    expect(cells("health")).toEqual(["goals-1"]);
    expect(cells("health", "energy")).toEqual(["goals-1", "goals-2"]);
    expect(cells("health", "energy", "sports", "other")).toEqual(["goals-1", "goals-2"]);
  });

  it("remédio só com sim", () => {
    expect(tableCells("medication", { takesMedication: "yes" })).toEqual(["capsules"]);
    expect(tableCells("medication", { takesMedication: "no" })).toEqual([]);
    expect(tableCells("medication", {})).toEqual([]);
  });

  it("no fim ficam a xícara, a corda e o relógio de quem contou o dia, a atividade e o sono", () => {
    expect(tableCells("done", answersWith({ lunch: "Nada", exercises: "yes", sleep: "poor" }))).toEqual([
      "cup",
      "rope",
      "clock",
    ]);
    expect(tableCells("done", answersWith({ evening: "Sopa" }))).toEqual(["cup"]);
    expect(tableCells("done", answersWith({ exercises: "no" }))).toEqual([]);
    expect(tableCells("done", minimal)).toEqual([]);
  });

  it("nunca mostram remédio nem alergia no fim, e nenhuma outra tela reage", () => {
    const everything = answersWith({
      goals: ["health", "energy"],
      takesMedication: "yes",
      allergy: "yes",
      allergyFoods: ["milk"],
      exercises: "yes",
      sleep: "good",
      morning: "Café",
    });
    expect(tableCells("done", everything)).toEqual(["cup", "rope", "clock"]);
    const quiet = SCREEN_IDS.filter((id) => id !== "goals" && id !== "medication");
    expect(quiet.flatMap((id) => tableCells(id, everything))).toEqual([]);
  });
});
