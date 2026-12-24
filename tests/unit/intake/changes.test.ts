import { describe, expect, it } from "vitest";
import { compareAnswers } from "@/domain/intake/changes";
import { answersWith, minimal } from "./sample";

const changes = (before: object, after: object) =>
  compareAnswers(answersWith(before as never), answersWith(after as never));

describe("o que mudou entre duas versões", () => {
  it("nada, quando as respostas são as mesmas", () => {
    expect(compareAnswers(minimal, { ...minimal })).toEqual([]);
    expect(changes({ conditions: ["anemia", "diabetes"] }, { conditions: ["diabetes", "anemia"] })).toEqual([]);
  });

  it("mostra o antes e o depois nas palavras do nutricionista", () => {
    expect(changes({ sleep: "good" }, { sleep: "poor" })).toEqual([
      { fieldId: "sleep", label: "Sono", before: "Bom", after: "Ruim" },
    ]);
  });

  it("nulo é sem resposta, antes ou depois", () => {
    expect(changes({}, { message: "Mudei de turno" })).toEqual([
      { fieldId: "message", label: "Recado", before: null, after: "Mudei de turno" },
    ]);
    expect(changes({ message: "Mudei de turno" }, {})[0]).toMatchObject({ before: "Mudei de turno", after: null });
  });

  it("vem na ordem das telas", () => {
    const result = changes({}, { sleep: "good", conditions: ["anemia"], goals: ["health"] });
    expect(result.map(({ fieldId }) => fieldId)).toEqual(["goals", "conditions", "sleep"]);
  });

  it("escreve lista, número e data como se lê", () => {
    const [birth, weight, conditions] = changes(
      { weight: "71.4" },
      { birthDate: "1985-09-30", weight: "70", conditions: ["hypertension", "diabetes", "anemia"] },
    );
    expect(birth).toMatchObject({ before: "03/09/1985", after: "30/09/1985" });
    expect(weight).toMatchObject({ before: "71,4 kg", after: "70 kg" });
    expect(conditions?.after).toBe("Hipertensão, diabetes e anemia");
  });

  it("não quebra com resposta antiga que não existe mais", () => {
    expect(compareAnswers({ ...minimal, bowel: "regular", goals: ["fly"] }, minimal)).toEqual([
      { fieldId: "goals", label: "Objetivo", before: "fly", after: "Comer melhor" },
    ]);
  });
});
