import { describe, expect, it } from "vitest";
import { EXAMPLE_ANSWERS } from "@/domain/intake/example";
import { analyze, classifyBmi } from "@/domain/intake/insights";
import { FIELDS } from "@/domain/intake/questions";
import { keyFigures, plainText, reportSections } from "@/domain/intake/summary";
import type { Answers } from "@/domain/intake/types";
import { ageFrom, optionsOf, parseAnswers } from "@/domain/intake/validation";

const TODAY = new Date(2027, 2, 15);
const minimal: Answers = {
  birthDate: "10/10/1990",
  sexAtBirth: "Feminino",
  goals: ["Emagrecer"],
  takesMedication: "Não",
  allergy: "Não",
};
const parse = (change: object = {}) => parseAnswers({ ...minimal, ...change }, TODAY);
const alertsFor = (change: Answers) => analyze({ ...minimal, ...change }, TODAY).alerts.map((alert) => alert.title);

describe("esquema das perguntas", () => {
  it("não repete identificadores", () => {
    const ids = FIELDS.map((field) => field.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("não repete opções dentro de uma pergunta", () => {
    for (const field of FIELDS) expect(new Set(optionsOf(field)).size).toBe(optionsOf(field).length);
  });
});

describe("validação no servidor", () => {
  it("aceita o exemplo inteiro sem perder nenhuma resposta", () => {
    expect(parseAnswers(EXAMPLE_ANSWERS, TODAY)).toEqual({ ok: true, answers: EXAMPLE_ANSWERS });
  });

  it("aceita só as perguntas obrigatórias", () => {
    expect(parse()).toEqual({ ok: true, answers: minimal });
  });

  it("aponta as obrigatórias que faltam, inclusive as condicionais", () => {
    const empty = parseAnswers(null, TODAY);
    expect(!empty.ok && Object.keys(empty.errors)).toEqual(["birthDate", "sexAtBirth", "goals", "takesMedication", "allergy"]);
    const allergic = parse({ allergy: "Sim" });
    expect(!allergic.ok && Object.keys(allergic.errors)).toEqual(["allergyFoods"]);
  });

  it("descarta campos desconhecidos, opções inventadas e respostas de perguntas escondidas", () => {
    const result = parse({
      isAdmin: "true",
      sleep: "Excelente",
      sexAtBirth: "Masculino",
      pregnancy: "Gestante",
      medications: "Insulina",
      obstacles: ["Doces", "Marcianos"],
    });
    expect(result).toEqual({ ok: true, answers: { ...minimal, sexAtBirth: "Masculino", obstacles: ["Doces"] } });
  });

  it("a opção exclusiva vence as outras", () => {
    const result = parse({ conditions: ["Diabetes", "Nenhum destes"] });
    expect(result.ok && result.answers.conditions).toEqual(["Nenhum destes"]);
  });

  it("confere faixas de números e datas", () => {
    const result = parse({ height: "1,68", birthDate: "31/02/1990" });
    expect(!result.ok && Object.keys(result.errors)).toEqual(["birthDate", "height"]);
  });

  it("não quebra com tipos trocados", () => {
    const result = parse({ weight: ["a"], obstacles: "x", goals: ["Emagrecer", 3], dislikes: { a: 1 }, lunch: null });
    expect(result).toEqual({ ok: true, answers: minimal });
  });
});

describe("idade", () => {
  it("só completa no dia do aniversário", () => {
    expect(ageFrom("15/03/2009", TODAY)).toBe(18);
    expect(ageFrom("16/03/2009", TODAY)).toBe(17);
  });
  it("recusa data futura ou inexistente", () => {
    expect(ageFrom("16/03/2027", TODAY)).toBeNaN();
    expect(ageFrom("29/02/2023", TODAY)).toBeNaN();
  });
});

describe("indicadores", () => {
  it.each([
    [18.4, 30, "baixo peso"],
    [18.5, 30, "eutrofia"],
    [25, 30, "sobrepeso"],
    [30, 30, "obesidade"],
    [22, 60, "baixo peso (idoso)"],
    [26.9, 60, "adequado (idoso)"],
    [27, 60, "sobrepeso (idoso)"],
    [25, 17, "sem classificação"],
  ])("IMC %d aos %i anos: %s", (bmi, age, label) => expect(classifyBmi(bmi, age, false)).toBe(label));

  it("não classifica IMC na gestação nem sem idade", () => {
    expect(classifyBmi(28, 30, true)).toBe("sem classificação");
    expect(classifyBmi(28, Number.NaN, false)).toBe("sem classificação");
  });

  it("calcula idade e IMC, ou deixa vazio o que não foi informado", () => {
    const { age, bmi } = analyze(EXAMPLE_ANSWERS, TODAY);
    expect(age).toBe(34);
    expect(bmi!.value).toBeCloseTo(27.4, 1);
    expect(analyze(minimal, TODAY)).toMatchObject({ bmi: null, alerts: [] });
  });
});

describe("pontos de atenção", () => {
  it.each<[string, Answers]>([
    ["Menor de 18 anos", { birthDate: "10/10/2012" }],
    ["Alergia ou intolerância: leite", { allergy: "Sim", allergyFoods: "leite" }],
    ["Não sabe se tem alergia ou intolerância", { allergy: "Não sei" }],
    ["Gestante", { pregnancy: "Gestante" }],
    ["Amamentando", { pregnancy: "Amamentando" }],
    ["Doença renal", { conditions: ["Rins"] }],
    ["Diabetes ou remédio para glicose", { conditions: ["Diabetes"] }],
    ["Diabetes ou remédio para glicose", { medications: "Insulina NPH" }],
    ["Doença celíaca", { conditions: ["Doença celíaca"] }],
    ["Cirurgia bariátrica", { conditions: ["Cirurgia bariátrica"] }],
    ["Usa varfarina", { medications: "Marevan 5 mg" }],
    ["Usa levotiroxina", { medications: "Puran T4" }],
    ["Usa metformina", { medications: "Glifage XR" }],
    ["Usa remédio ou suplemento, mas não disse qual", { takesMedication: "Sim" }],
  ])("%s", (title, answers) => expect(alertsFor(answers)).toEqual([title]));

  it("trata reação grave de alergia com mais firmeza", () => {
    const detail = (reactions: string[]) =>
      analyze({ ...minimal, allergy: "Sim", allergyFoods: "Camarão", allergyReactions: reactions }, TODAY).alerts[0]!.detail;
    expect(detail([])).toBe("Confirmar a reação.");
    expect(detail(["Coceira ou manchas"])).toBe("Relatou coceira ou manchas.");
    expect(detail(["Coceira ou manchas", "Falta de ar"])).toMatch(/^Relatou coceira ou manchas e falta de ar\. Pode ser grave/);
  });

  it("todo valor citado nas regras existe entre as opções", () => {
    const options = FIELDS.flatMap((field) => optionsOf(field));
    for (const value of ["Rins", "Diabetes", "Doença celíaca", "Cirurgia bariátrica", "Inchaço no rosto", "Falta de ar", "Desmaio"]) {
      expect(options).toContain(value);
    }
  });
});

describe("resumo", () => {
  const rowsOf = (answers: Answers, title: string) => reportSections(answers).find((section) => section.title === title)!.rows;

  it("não esquece nenhuma pergunta", () => {
    const everything = plainText("Marina", EXAMPLE_ANSWERS, TODAY).toLowerCase();
    for (const value of Object.entries(EXAMPLE_ANSWERS).flatMap(([id, value]) => (id === "birthDate" ? [] : value))) {
      if (value !== "Sim") expect(everything).toContain(value!.toLowerCase().replace("\n", "; "));
    }
  });

  it("mostra o detalhe no lugar do Sim, e o Sim quando não há detalhe", () => {
    const exercise = (answers: Answers) =>
      rowsOf({ ...minimal, ...answers }, "Rotina").find((row) => row.label === "Atividade física")!.value;
    expect(exercise({ exercises: "Sim", activities: "Natação" })).toBe("Natação");
    expect(exercise({ exercises: "Sim" })).toBe("Sim");
    expect(exercise({ exercises: "Não" })).toBe("Não");
    expect(exercise({})).toBe("");
  });

  it("deixa à vista o que não foi respondido e omite perguntas escondidas", () => {
    expect(rowsOf({ ...minimal, sexAtBirth: "Masculino" }, "Saúde")).toEqual([
      { label: "Condições", value: "" },
      { label: "Remédios e suplementos", value: "Não" },
      { label: "Alergia ou intolerância", value: "Não" },
    ]);
    expect(plainText("Ana", minimal, TODAY)).toContain("- Condições: não respondeu");
  });

  it("destaca as medidas", () => {
    expect(keyFigures(EXAMPLE_ANSWERS, TODAY).map((row) => `${row.label}: ${row.value}`)).toEqual([
      "Peso: 74,5 kg",
      "Altura: 165 cm",
      "IMC, sobrepeso: 27,4",
      "Intestino: Preso",
      "Sono: Ruim",
    ]);
  });
});
