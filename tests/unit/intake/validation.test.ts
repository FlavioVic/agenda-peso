import { describe, expect, it } from "vitest";
import { cleanAnswers, parseAnswers, screenProblems } from "@/domain/intake/validation";
import { ok } from "@/domain/result";
import { answersWith, inPerson, letters, minimal, online } from "./sample";

const parse = (raw: unknown, context = inPerson) => parseAnswers(raw, context);
const problemOf = (raw: unknown, context = inPerson) => {
  const result = parse(raw, context);
  return result.ok ? null : `${result.error} ${result.fieldId}`;
};
const kept = (change: Parameters<typeof answersWith>[0], context = online) =>
  cleanAnswers(answersWith(change), context);

describe("anamnese inteira", () => {
  it("passa só com as obrigatórias", () => {
    expect(parse(minimal)).toEqual(ok(minimal));
  });

  it("aponta a primeira que falta, na ordem das telas", () => {
    expect(problemOf({})).toBe("invalid goals");
    expect(problemOf({ goals: ["health"] })).toBe("invalid birthDate");
    expect(problemOf(answersWith({ birthDate: "2010-01-01" }))).toBe("invalid guardianName");
    expect(problemOf(answersWith({ allergy: "yes" }))).toBe("invalid allergyFoods");
    expect(problemOf(answersWith({ allergy: "yes", allergyFoods: ["other"] }))).toBe("invalid otherAllergyFood");
    expect(problemOf(answersWith({ allergy: "unsure", allergyFoods: ["other"] }))).toBeNull();
  });

  it.each([null, undefined, 7, "texto", [], [["goals"]], { goals: { a: 1 } }])(
    "não quebra com %j no lugar das respostas",
    (raw) => {
      expect(problemOf(raw)).toBe("invalid goals");
      expect(cleanAnswers(raw, inPerson)).toEqual({});
    },
  );

  it("ignora o que não é pergunta, inclusive nome herdado do objeto", () => {
    expect(parse({ ...minimal, cpf: "123", bowel: "regular", __proto__: { sleep: "poor" } })).toEqual(ok(minimal));
    expect(parse(JSON.parse('{"__proto__": {"goals": ["health"]}, "constructor": "x"}')).ok).toBe(false);
  });
});

describe("o que perde a condição some", () => {
  it("trocar feminino por masculino apaga a gestação", () => {
    const female = kept({ birthDate: "1994-03-02", sexAtBirth: "female", pregnancy: "pregnant" });
    expect(female.pregnancy).toBe("pregnant");
    expect(cleanAnswers({ ...female, sexAtBirth: "male" }, inPerson)).not.toHaveProperty("pregnancy");
  });

  it("trocar sim por não apaga o detalhe", () => {
    const change = { takesMedication: "yes", medications: "Losartana", exercises: "yes", activities: "Vôlei" };
    expect(kept(change)).toMatchObject(change);
    const undone = cleanAnswers({ ...kept(change), takesMedication: "no", exercises: "no" }, online);
    expect(undone).not.toHaveProperty("medications");
    expect(undone).not.toHaveProperty("activities");
  });

  it("apaga em cadeia: sem alergia, somem a comida, a outra comida e a reação", () => {
    const change = { allergyFoods: ["milk", "other"], otherAllergyFood: "Kiwi", allergyReactions: ["skin"] };
    expect(kept({ allergy: "yes", ...change })).toMatchObject(change);
    expect(kept({ allergy: "no", ...change })).toEqual(minimal);
  });

  it("corrigir o nascimento apaga o responsável", () => {
    expect(kept({ birthDate: "2010-01-01", guardianName: "Lia Prado" }).guardianName).toBe("Lia Prado");
    expect(kept({ birthDate: "1990-01-01", guardianName: "Lia Prado" })).not.toHaveProperty("guardianName");
  });

  it("peso e altura só existem no on-line", () => {
    const change = { weight: "71.4", height: "163" };
    expect(kept(change, online)).toMatchObject(change);
    expect(kept(change, inPerson)).toEqual(minimal);
  });
});

describe("texto", () => {
  it("tira espaço das pontas e trata campo vazio como sem resposta", () => {
    expect(kept({ message: "  Trabalho à noite \n" }).message).toBe("Trabalho à noite");
    expect(kept({ message: " \n " })).not.toHaveProperty("message");
    expect(problemOf(answersWith({ birthDate: "2010-01-01", guardianName: "  " }))).toBe("invalid guardianName");
  });

  it("guarda a quebra de linha, num formato só, e joga fora caractere de controle", () => {
    const typed = { takesMedication: "yes", medications: "Losartana\r\nPuran\u0000 T4\u0007" };
    expect(kept(typed).medications).toBe("Losartana\nPuran T4");
  });

  it("troca a tabulação por espaço, para duas palavras coladas de uma planilha não virarem uma", () => {
    expect(kept({ lunch: "Arroz\tfeijão" }).lunch).toBe("Arroz feijão");
  });

  it.each([".", "123", "- -", "🙂"])("o responsável de um menor não pode ser só %s", (guardianName) => {
    expect(problemOf(answersWith({ birthDate: "2011-01-01", guardianName }))).toBe("invalid guardianName");
    expect(screenProblems("birth", answersWith({ birthDate: "2011-01-01", guardianName }), inPerson)).toEqual([
      { fieldId: "guardianName", reason: "invalid" },
    ]);
  });

  it("não guarda meio emoji quando o texto passa do limite", () => {
    const cut = kept({ message: `${letters(999)}😀` }).message;
    expect(cut).toBe(letters(999));
    expect(kept({ message: `${letters(998)}😀` }).message).toBe(`${letters(998)}😀`);
  });

  it("campo de uma linha fica em uma linha", () => {
    const answers = kept({ birthDate: "2010-01-01", guardianName: "Lia \n  Prado", message: "Um\nDois" });
    expect(answers).toMatchObject({ guardianName: "Lia Prado", message: "Um\nDois" });
  });

  it("aceita mil letras e recusa mil e uma em todo campo longo", () => {
    for (const id of ["medications", "morning", "lunch", "afternoon", "evening", "message"]) {
      const answers = (size: number) => answersWith({ takesMedication: "yes", [id]: letters(size) });
      expect(problemOf(answers(1_000)), id).toBeNull();
      expect(problemOf(answers(1_001)), id).toBe(`invalid ${id}`);
    }
  });

  it("no rascunho, corta o que passou do limite em vez de perder tudo", () => {
    expect(cleanAnswers({ message: letters(1_500) }, inPerson).message).toHaveLength(1_000);
  });
});

describe("número", () => {
  it.each([
    ["71,4", "71.4"],
    [" 71.40 ", "71.4"],
    ["71", "71"],
    ["71,46", "71.5"],
    ["71 kg", "71"],
    [71.4, "71.4"],
  ])("peso %s fica %s", (weight, expected) => expect(kept({ weight: weight as string }).weight).toBe(expected));

  it.each([
    ["163", "163"],
    ["1,63", "163"],
    ["1.63", "163"],
    ["1,63 m", "163"],
    ["163 cm", "163"],
    ["1", "100"],
    ["2,3", "230"],
  ])("altura %s fica %s", (height, expected) => expect(kept({ height }).height).toBe(expected));

  it.each([
    ["weight", "24,9"],
    ["weight", "401"],
    ["weight", "setenta"],
    ["weight", "7e1"],
    ["weight", "-70"],
    ["weight", "1.071,4"],
    ["height", "0,99"],
    ["height", "2,31"],
    ["height", "99"],
    ["height", "231"],
  ])("%s %s não vale", (id, value) => {
    expect(problemOf(answersWith({ [id]: value }), online)).toBe(`invalid ${id}`);
    expect(kept({ [id]: value })).not.toHaveProperty(id);
  });
});

describe("nascimento", () => {
  it.each(["2026-12-24", "2027-02-29", "1905-12-23", "03/09/1985", "1985-9-3"])("%s não vale", (birthDate) => {
    expect(problemOf(answersWith({ birthDate }))).toBe("invalid birthDate");
  });

  it("vale hoje, 29 de fevereiro e 120 anos", () => {
    expect(problemOf(answersWith({ birthDate: "2026-12-23", guardianName: "Lia Prado" }))).toBeNull();
    expect(problemOf(answersWith({ birthDate: "2004-02-29" }))).toBeNull();
    expect(problemOf(answersWith({ birthDate: "1905-12-24" }))).toBeNull();
  });
});

describe("escolha", () => {
  it("opção que não existe conta como sem resposta", () => {
    expect(problemOf(answersWith({ allergy: "maybe" }))).toBe("invalid allergy");
    expect(problemOf(answersWith({ goals: ["fly"] }))).toBe("invalid goals");
    expect(kept({ goals: ["fly", "health"], sleep: "toString" })).toEqual(answersWith({ goals: ["health"] }));
  });

  it("fica na ordem da tela, sem repetir", () => {
    expect(kept({ goals: ["energy", "eat_better", "energy"] }).goals).toEqual(["eat_better", "energy"]);
  });

  it("se vier uma condição junto com nenhuma, vale a condição: é a que não pode se perder", () => {
    expect(kept({ conditions: ["none", "diabetes"] }).conditions).toEqual(["diabetes"]);
    expect(kept({ conditions: ["none"] }).conditions).toEqual(["none"]);
  });
});

describe("uma tela só", () => {
  it("diz qual campo e se falta ou está errado", () => {
    expect(screenProblems("birth", {}, inPerson)).toEqual([
      { fieldId: "birthDate", reason: "missing" },
      { fieldId: "sexAtBirth", reason: "missing" },
    ]);
    expect(screenProblems("birth", answersWith({ birthDate: "2027-01-01" }), inPerson)).toEqual([
      { fieldId: "birthDate", reason: "invalid" },
    ]);
    expect(screenProblems("measures", { weight: "7" }, online)).toEqual([{ fieldId: "weight", reason: "invalid" }]);
  });

  it("deixa seguir em branco o que é opcional", () => {
    for (const screen of ["consent", "obstacles", "measures", "conditions", "day", "sleep", "message"] as const) {
      expect(screenProblems(screen, {}, online)).toEqual([]);
    }
  });
});
