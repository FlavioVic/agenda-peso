import { describe, expect, it } from "vitest";
import { EXAMPLE_ANSWERS } from "@/domain/intake/example";
import { analyze, classifyBmi, headline, sleepHours } from "@/domain/intake/insights";
import { FIELDS, FOOD_RELATIONSHIP } from "@/domain/intake/questions";
import { frequencyRows, plainText, summarySections } from "@/domain/intake/summary";
import type { Answers } from "@/domain/intake/types";
import { ageFrom, isVisible, optionsOf, parseAnswers } from "@/domain/intake/validation";

const TODAY = new Date(2027, 2, 15);
const minimal: Answers = {
  name: "Ana Teste",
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

it("mudar uma resposta esconde também as perguntas que dependiam dela", () => {
  const answers = {
    ...minimal,
    sexAtBirth: "Masculino",
    pregnancy: "Gestante",
    weightChange: "Emagreci",
    shareMeasures: "Prefiro na consulta",
  };
  const visible = FIELDS.filter((field) => isVisible(field, answers)).map((field) => field.id);
  for (const id of ["pregnancy", "pregnancyWeeks", "menstruation", "weightChange", "weightChangeKg"]) expect(visible).not.toContain(id);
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
    expect(!empty.ok && Object.keys(empty.errors)).toEqual(["name", "birthDate", "sexAtBirth", "goals", "takesMedication", "allergy"]);
    const allergic = parse({ allergy: "Sim" });
    expect(!allergic.ok && Object.keys(allergic.errors)).toEqual(["allergyFoods"]);
  });

  it("descarta campos desconhecidos, opções inventadas e respostas de perguntas escondidas", () => {
    const result = parse({
      isAdmin: "true",
      sleepQuality: "Excelente",
      sexAtBirth: "Masculino",
      pregnancy: "Gestante",
      pregnancyWeeks: "20",
      household: ["Filhos", "Marcianos"],
    });
    expect(result).toEqual({ ok: true, answers: { ...minimal, sexAtBirth: "Masculino", household: ["Filhos"] } });
  });

  it("a opção exclusiva vence as outras", () => {
    const result = parse({ conditions: ["Diabetes", "Nenhum destes"] });
    expect(result.ok && result.answers.conditions).toEqual(["Nenhum destes"]);
  });

  it("confere faixas de números e datas", () => {
    const measures = { shareMeasures: "Sim", height: "1,68", birthDate: "31/02/1990" };
    const result = parse(measures);
    expect(!result.ok && Object.keys(result.errors)).toEqual(["birthDate", "height"]);
  });

  it("não quebra com tipos trocados", () => {
    const result = parse({
      medications: "x",
      yesterday: ["a"],
      stapleFrequency: { beans: 9 },
      goals: ["Emagrecer", 3],
      nickname: { a: 1 },
    });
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

  it("conta o sono atravessando a meia-noite", () => {
    expect(sleepHours("23:00", "06:30")).toBe(7.5);
    expect(sleepHours("00:30", "06:00")).toBe(5.5);
    expect(sleepHours("", "06:00")).toBeNaN();
  });

  it("resume a paciente de exemplo", () => {
    const { age, bmi, waterLiters, sleepHours: sleep } = analyze(EXAMPLE_ANSWERS, TODAY);
    expect(age).toBe(34);
    expect(bmi!.value).toBeCloseTo(27.4, 1);
    expect([waterLiters, sleep]).toEqual([0.8, 5.5]);
  });

  it("deixa vazio o que não foi informado", () => {
    expect(analyze(minimal, TODAY)).toMatchObject({ bmi: null, sleepHours: null, waterLiters: null, alerts: [] });
  });
});

describe("pontos de atenção", () => {
  it.each<[string, Answers]>([
    ["Menor de 18 anos", { birthDate: "10/10/2012" }],
    ["Gestação", { pregnancy: "Gestante" }],
    ["Amamentação", { pregnancy: "Amamentando" }],
    ["Sangue nas fezes", { bloodInStool: "Sim" }],
    ["Relação com a comida pede cuidado", { foodRelationship: [FOOD_RELATIONSHIP.purging] }],
    ["Doença renal", { conditions: ["Doença renal"] }],
    ["Diabetes ou remédio para glicose", { medications: [{ name: "Insulina NPH" }] }],
    ["Doença celíaca", { conditions: ["Doença celíaca"] }],
    ["Cirurgia bariátrica", { surgeryDetails: "Bariátrica em 2019" }],
    ["Usa varfarina", { medications: [{ name: "Marevan" }] }],
    ["Usa levotiroxina", { medications: [{ name: "Puran T4" }] }],
    ["Usa metformina", { medications: [{ name: "Glifage XR" }] }],
    ["Sintoma digestivo que pede avaliação", { digestiveSymptoms: ["Vômito"] }],
    ["Falta de dinheiro para comida", { foodInsecurity: "Sim" }],
  ])("%s", (title, answers) => expect(alertsFor(answers)).toEqual([title]));

  it("trata reação grave de alergia com mais firmeza", () => {
    const [mild] = analyze({ ...minimal, allergy: "Sim", allergyFoods: "Camarão", allergyReactions: ["Coceira ou manchas"] }, TODAY).alerts;
    const [severe] = analyze({ ...minimal, allergy: "Sim", allergyFoods: "Camarão", allergyReactions: ["Falta de ar"] }, TODAY).alerts;
    expect(mild!.title).toBe("Alergia a camarão");
    expect(mild!.detail).not.toContain("grave");
    expect(severe!.detail).toContain("Pode ser grave");
  });

  it("avisa sobre perda de peso acima de 5% do peso anterior, sem intenção", () => {
    const loss = (kg: string, intended = "Não"): Answers => ({
      weight: "76",
      weightChange: "Emagreci",
      weightChangeKg: kg,
      weightChangeIntended: intended,
    });
    const title = "Perda de peso sem intenção clara";
    expect(alertsFor(loss("4"))).toEqual([]); // 4 de 80 kg: exatamente 5%
    expect(alertsFor(loss("4,1"))).toEqual([title]);
    expect(alertsFor(loss("8", "Sim"))).toEqual([]);
  });
});

describe("resumo", () => {
  it("abre com quem é, o que busca e o que relata", () => {
    expect(headline(EXAMPLE_ANSWERS, 34)).toBe(
      "34 anos, técnica de enfermagem. Busca emagrecer, melhorar a digestão e ter mais energia. " +
        "Relata problema de tireoide e gastrite, refluxo ou úlcera. “Chego em casa sem energia para brincar com minha filha.”",
    );
  });

  it("separa o que foi respondido do que ficou em branco e omite perguntas escondidas", () => {
    const health = summarySections(minimal, TODAY).find((section) => section.title === "Saúde")!;
    expect(health.answered).toEqual([]);
    expect(health.unanswered).toContain("Condições");
    expect(health.unanswered).not.toContain("Qual cirurgia");
  });

  it("traduz a frequência semanal", () => {
    const rows = frequencyRows(EXAMPLE_ANSWERS, "staple").map((row) => row.text);
    expect(rows).toEqual(["5–6 dias", "1–2 dias", "3–4 dias", "Todo dia", "Todo dia", "3–4 dias", "Nunca"]);
  });

  it("gera o texto para o prontuário", () => {
    const summary = plainText(EXAMPLE_ANSWERS, TODAY);
    expect(summary).toContain("IMC 27,4 (sobrepeso), medidas relatadas");
    expect(summary).toContain("- Almoço: 13:00 | Casa | 4 colheres de sopa de arroz; 1 concha de feijão");
    expect(summary).not.toMatch(/undefined|NaN/);
  });
});
