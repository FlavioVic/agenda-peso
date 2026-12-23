import { list, text } from "./answers";
import type { Answers, Step } from "./types";

const YES_NO = ["Sim", "Não"] as const;
const NONE_OF_CONDITIONS = "Nenhum destes";

const is = (id: string, value: string) => (answers: Answers) => text(answers, id) === value;

/**
 * O formulário inteiro é este dado. A tela, a validação, o resumo e o PDF são derivados dele.
 * É curto de propósito: o que pede conversa fica em CONSULTATION_TOPICS, para o nutricionista perguntar.
 */
export const STEPS: Step[] = [
  {
    title: "Você",
    fields: [
      { id: "birthDate", title: "Sobre você", kind: "date", label: "Data de nascimento", short: "Nascimento", required: true },
      {
        id: "sexAtBirth",
        screen: "same",
        kind: "single",
        label: "Sexo ao nascer",
        short: "Sexo ao nascer",
        required: true,
        options: ["Feminino", "Masculino"],
      },
      {
        id: "goals",
        title: "Seu objetivo",
        kind: "multiple",
        label: "O que você busca?",
        hint: "Marque quantos quiser.",
        short: "Objetivo",
        required: true,
        options: [
          "Emagrecer",
          "Ganhar massa",
          "Ganhar peso",
          "Cuidar da saúde",
          "Melhorar exames",
          "Ter mais energia",
          "Melhorar no esporte",
          "Comer melhor",
          "Outro",
        ],
      },
      {
        id: "otherGoal",
        kind: "text",
        label: "Qual?",
        short: "Outro objetivo",
        when: (answers) => list(answers, "goals").includes("Outro"),
      },
      {
        id: "obstacles",
        title: "O que mais atrapalha?",
        kind: "multiple",
        label: "O que mais atrapalha a sua alimentação?",
        short: "O que atrapalha",
        options: ["Falta de tempo", "Ansiedade", "Beliscar", "Doces", "Comer fora", "Não cozinho", "Dinheiro", "Fim de semana", "Desânimo"],
      },
      {
        id: "weight",
        title: "Peso e altura",
        kind: "number",
        label: "Peso (kg)",
        hint: "Se não souber, pule.",
        short: "Peso",
        unit: "kg",
        min: 25,
        max: 400,
      },
      { id: "height", screen: "same", kind: "number", label: "Altura (cm)", short: "Altura", unit: "cm", min: 100, max: 230 },
    ],
  },
  {
    title: "Saúde",
    fields: [
      {
        id: "conditions",
        title: "Tem ou já teve?",
        kind: "multiple",
        label: "Você tem ou já teve algum destes?",
        hint: "Marque todos que valem.",
        short: "Condições",
        exclusive: NONE_OF_CONDITIONS,
        options: [
          "Pressão alta",
          "Diabetes",
          "Pré-diabetes",
          "Colesterol alto",
          "Tireoide",
          "Coração",
          "Rins",
          "Fígado",
          "Gastrite ou refluxo",
          "Doença celíaca",
          "Doença intestinal",
          "Anemia",
          "Câncer",
          "Ansiedade ou depressão",
          "Cirurgia bariátrica",
          "Outra",
        ],
      },
      {
        id: "conditionDetails",
        kind: "text",
        label: "Quer explicar?",
        short: "Detalhes",
        when: (answers) => list(answers, "conditions").some((item) => item !== NONE_OF_CONDITIONS),
      },
      {
        id: "pregnancy",
        screen: "own",
        kind: "single",
        label: "Está em uma destas fases?",
        short: "Gestação e amamentação",
        options: ["Gestante", "Amamentando", "Tentando engravidar", "Nenhuma"],
        when: is("sexAtBirth", "Feminino"),
      },
      {
        id: "takesMedication",
        title: "Usa remédio ou suplemento?",
        kind: "single",
        label: "Usa algum remédio ou suplemento?",
        short: "Remédios e suplementos",
        required: true,
        options: YES_NO,
      },
      {
        id: "medications",
        kind: "longtext",
        label: "Quais e quanto?",
        placeholder: "Um por linha",
        short: "Remédios e suplementos",
        when: is("takesMedication", "Sim"),
      },
      {
        id: "allergy",
        title: "Alergia ou intolerância?",
        kind: "single",
        label: "Tem alergia ou intolerância a algum alimento?",
        short: "Alergia ou intolerância",
        required: true,
        options: YES_NO,
      },
      {
        id: "allergyFoods",
        kind: "text",
        label: "A quê?",
        short: "Alergia ou intolerância",
        required: true,
        when: is("allergy", "Sim"),
      },
      {
        id: "allergyReactions",
        kind: "multiple",
        label: "O que acontece?",
        short: "Reação",
        options: ["Gases ou estufamento", "Diarreia", "Coceira ou manchas", "Inchaço no rosto", "Falta de ar", "Desmaio"],
        when: is("allergy", "Sim"),
      },
    ],
  },
  {
    title: "Rotina",
    fields: [
      {
        id: "eatingPattern",
        title: "Como você come?",
        kind: "multiple",
        label: "Segue algum jeito próprio de comer?",
        short: "Padrão alimentar",
        exclusive: "Como de tudo",
        options: ["Vegetariano", "Vegano", "Sem glúten", "Sem lactose", "Restrição religiosa"],
      },
      { id: "dislikes", screen: "same", kind: "text", label: "O que você não come?", short: "Não come" },
      {
        id: "bowel",
        title: "Seu intestino",
        kind: "single",
        label: "Como funciona o seu intestino?",
        short: "Intestino",
        options: ["Normal", "Preso", "Solto", "Varia"],
      },
      {
        id: "sleep",
        title: "Seu sono",
        kind: "single",
        label: "Como é o seu sono?",
        short: "Sono",
        options: ["Bom", "Mais ou menos", "Ruim"],
      },
      { id: "exercises", kind: "single", label: "Faz atividade física?", short: "Atividade física", options: YES_NO },
      {
        id: "activities",
        kind: "text",
        label: "Qual e quantas vezes por semana?",
        short: "Atividade física",
        when: is("exercises", "Sim"),
      },
    ],
  },
  {
    title: "Alimentação",
    fields: [
      { id: "morning", title: "O que você come em um dia comum?", kind: "longtext", label: "Manhã", short: "Manhã" },
      { id: "lunch", screen: "same", kind: "longtext", label: "Almoço", short: "Almoço" },
      { id: "afternoon", screen: "same", kind: "longtext", label: "Tarde", short: "Tarde" },
      { id: "evening", screen: "same", kind: "longtext", label: "Noite", short: "Noite" },
      { id: "message", title: "Quer contar mais algo?", kind: "longtext", label: "Quer contar mais alguma coisa?", short: "Recado" },
    ],
  },
];

export const FIELDS = STEPS.flatMap((step) => step.fields);

/** O que saiu do formulário para ele ser curto e fica para a conversa. */
export const CONSULTATION_TOPICS = [
  "Perdeu peso sem querer?",
  "Sangue nas fezes ou dor?",
  "Relação com a comida e com o corpo",
  "Álcool e cigarro",
  "Doenças na família",
  "Exames recentes",
  "Rotina, horários e quem cozinha",
  "Água, café e refrigerante",
] as const;
