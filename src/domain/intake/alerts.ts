import { lowerFirst, sentence } from "./display";
import type { Evidence } from "./evidence";
import { FIELDS } from "./fields";
import type { Answers, ReportAlert } from "./types";

interface Rule extends Omit<ReportAlert, "title"> {
  title: string | ((answers: Answers) => string);
  when: (evidence: Evidence) => boolean;
}

/** "leite, ovo e kiwi", com o nome que a pessoa escreveu no lugar de "outro". */
function foods({ allergyFoods = [], otherAllergyFood }: Answers) {
  const labels: Record<string, string> = FIELDS.allergyFoods.options;
  const names = [allergyFoods]
    .flat()
    .flatMap((food) => (food === "other" ? (otherAllergyFood ?? []) : (labels[food] ?? food)));
  return names.length > 0 ? sentence(names.map(lowerFirst)) : "não disse qual";
}

const isAdult = ({ age }: Evidence) => age !== null && age >= 20;
const wantsToLoseWeight = ({ has }: Evidence) => has("goals", "lose_weight");
const hadSevereReaction = ({ has }: Evidence) => has("allergyReactions", "breathing", "swelling", "fainting");

/**
 * Só para o nutricionista, nunca para o paciente, e nenhuma é diagnóstico. A ordem é a da tela: as críticas pelo
 * tamanho do dano, com menor de idade por último, porque a idade já está no alto.
 */
const RULES: Rule[] = [
  {
    id: "severe_food_reaction",
    severity: "critical",
    when: hadSevereReaction,
    title: (answers) => `Reação forte a comida: ${foods(answers)}`,
    detail: "Tirar do plano e confirmar se há acompanhamento médico.",
  },
  {
    id: "hypoglycemia_risk",
    severity: "critical",
    when: ({ takes }) => takes("hypoglycemic"),
    title: "Usa remédio que pode baixar demais a glicose",
    detail: "Ver risco de hipoglicemia antes de mexer em horário, carboidrato, jejum ou treino.",
  },
  {
    id: "food_distress",
    severity: "critical",
    when: ({ has }) => has("conditions", "food_distress"),
    title: "Contou relação difícil com a comida",
    detail: "Perguntar antes se quer ser pesado. Evitar meta de peso e alinhar com quem já acompanha.",
  },
  {
    id: "low_weight_wants_loss",
    severity: "critical",
    when: (evidence) => evidence.hasLowWeight && isAdult(evidence) && wantsToLoseWeight(evidence),
    title: "Quer perder peso e já está abaixo da faixa",
    detail: "Conversar sobre o motivo antes de qualquer meta.",
  },
  {
    id: "young_low_weight_wants_loss",
    severity: "critical",
    when: (evidence) => evidence.hasLowWeight && !isAdult(evidence) && wantsToLoseWeight(evidence),
    title: "18 ou 19 anos, com peso baixo, quer perder peso",
    detail:
      "Conversar sobre o motivo antes de qualquer meta, perguntar da relação com a comida e conferir na curva de IMC para idade.",
  },
  {
    id: "pregnant",
    severity: "critical",
    when: ({ has }) => has("pregnancy", "pregnant"),
    title: "Gestante",
    detail: "Não propor perda de peso. Alinhar com o pré-natal e usar o peso de antes da gestação.",
  },
  {
    id: "warfarin",
    severity: "critical",
    when: ({ takes }) => takes("warfarin"),
    title: "Usa varfarina",
    detail: "Manter regular o consumo de verduras ricas em vitamina K, sem cortar. Avisar o médico se a dieta mudar.",
  },
  {
    id: "kidney",
    severity: "critical",
    when: ({ has }) => has("conditions", "kidney"),
    title: "Problema nos rins",
    detail:
      "Confirmar qual é e em que fase: a proteína indicada muda antes e durante a diálise. Potássio, fósforo e líquidos, com a equipe médica.",
  },
  {
    id: "celiac",
    severity: "critical",
    when: ({ has }) => has("conditions", "celiac"),
    title: "Doença celíaca",
    detail: "Plano sem glúten, para a vida toda, e atenção ao preparo junto com outros alimentos.",
  },
  {
    id: "minor",
    severity: "critical",
    when: ({ age }) => age !== null && age < 18,
    title: "Menor de 18 anos",
    detail: "Atender com o responsável e usar referência própria para a idade.",
  },
  {
    id: "food_reaction",
    severity: "watch",
    when: (evidence) => evidence.has("allergy", "yes", "unsure") && !hadSevereReaction(evidence),
    title: (answers) => `Comida que faz mal: ${foods(answers)}`,
    detail: "Confirmar a reação e a quantidade. Pode ser alergia ou intolerância.",
  },
  {
    id: "low_weight",
    severity: "watch",
    when: (evidence) => evidence.hasLowWeight && !wantsToLoseWeight(evidence),
    title: "Peso baixo para a altura",
    detail: "Perguntar se perdeu peso sem querer e em quanto tempo.",
  },
  {
    id: "glp1",
    severity: "watch",
    when: ({ takes }) => takes("glp1"),
    title: "Usa remédio do tipo GLP-1, para diabetes ou peso",
    detail: "Perguntar sobre enjoo e apetite. Cuidar da proteína e da massa muscular.",
  },
  {
    id: "medication_unnamed",
    severity: "watch",
    when: ({ has, filled }) => has("takesMedication", "yes") && !filled("medications"),
    title: "Usa remédio, mas não disse qual",
    detail: "Perguntar nome, dose e horário.",
  },
  {
    id: "bariatric",
    severity: "watch",
    when: ({ has }) => has("conditions", "bariatric"),
    title: "Fez cirurgia para reduzir o estômago",
    detail: "Conferir quando foi, os suplementos em uso e os últimos exames: o acompanhamento é para a vida toda.",
  },
  {
    id: "breastfeeding",
    severity: "watch",
    when: ({ has }) => has("pregnancy", "breastfeeding"),
    title: "Amamentando",
    detail: "Produzir leite gasta energia. Combinar com calma qualquer meta de peso.",
  },
  {
    id: "levothyroxine",
    severity: "watch",
    when: ({ takes }) => takes("levothyroxine"),
    title: "Usa levotiroxina",
    detail: "Conferir o intervalo até a comida e o café, e a distância de cálcio e ferro.",
  },
  {
    id: "b12",
    severity: "watch",
    when: ({ takes, has }) => takes("metformin") || has("eatingPattern", "vegan"),
    title: "Atenção à vitamina B12",
    detail: "Ver exames recentes e se já suplementa.",
  },
];

export const alertsFor = (evidence: Evidence): ReportAlert[] =>
  RULES.filter(({ when }) => when(evidence)).map(({ id, severity, title, detail }) => ({
    id,
    severity,
    title: typeof title === "string" ? title : title(evidence.answers),
    detail,
  }));
