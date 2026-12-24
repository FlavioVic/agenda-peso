import type { FieldId } from "@/domain/intake/fields";
import type { ScreenId } from "@/domain/intake/types";
import type { Mode } from "@/domain/scheduling/types";

interface ScreenText {
  title: string;
  /** Só quando muda a resposta. */
  hint?: string;
}

/** O aceite tem o próprio arquivo: `consent.ts`. */
export const intakeScreens: Record<Exclude<ScreenId, "consent">, ScreenText> = {
  goals: { title: "O que você quer alcançar?", hint: "Pode marcar mais de um." },
  birth: { title: "Quando você nasceu?", hint: "Idade e sexo mudam o que cada um precisa comer." },
  obstacles: { title: "O que mais atrapalha no dia a dia?", hint: "Pode marcar mais de um." },
  measures: { title: "Quais são seu peso e sua altura?", hint: "Pela tela não dá para medir. Vale aproximado." },
  conditions: { title: "Tem algum problema de saúde?", hint: "Marque também o que já está controlado." },
  medication: { title: "Toma algum remédio ou vitamina?", hint: "Suplemento e anticoncepcional também contam." },
  allergy: { title: "Alguma comida faz mal para você?", hint: "Vale alergia e vale intolerância." },
  pattern: { title: "Tem comida que você não come?" },
  activity: { title: "Faz alguma atividade física?", hint: "Caminhada, faxina e bicicleta também contam." },
  day: { title: "O que você come num dia comum?", hint: "Vale do jeito que é. Pode ser só uma palavra." },
  sleep: { title: "Como você tem dormido?" },
  message: {
    title: "Quer contar mais alguma coisa?",
    hint: "Lido só perto da consulta. Se for urgente, ligue 188 ou 192.",
  },
};

/** O segundo passo de `allergy`, na mesma tela. */
export const allergyReactionStep: ScreenText = { title: "O que você sente?", hint: "Pode marcar mais de um." };

interface FieldText {
  /** Quando repete o título, serve só para quem ouve a tela. */
  label: string;
  hint?: string;
  /** Aparece apagado no campo vazio, e combina com o que está na mesa. Em `day`, só no campo em foco. */
  example?: string;
}

export const intakeFields: Record<FieldId, FieldText> = {
  goals: { label: "O que você quer alcançar" },
  otherGoal: { label: "O quê?", example: "Levar marmita para o trabalho" },
  birthDate: { label: "Data de nascimento" },
  guardianName: {
    label: "Nome do responsável",
    hint: "Não mandamos mensagem automática para essa pessoa.",
  },
  sexAtBirth: { label: "Sexo ao nascer" },
  pregnancy: { label: "Está grávida ou amamentando?" },
  obstacles: { label: "O que mais atrapalha" },
  weight: { label: "Peso" },
  height: { label: "Altura" },
  conditions: { label: "Problemas de saúde" },
  conditionDetails: { label: "Quer explicar melhor?", example: "Descobri num exame do ano passado" },
  takesMedication: { label: "Toma remédio, vitamina ou suplemento" },
  medications: {
    label: "Quais, e quanto de cada?",
    example: "Losartana 50 mg, uma de manhã",
  },
  allergy: { label: "Comida que faz mal" },
  allergyFoods: { label: "Quais?" },
  otherAllergyFood: { label: "Que comida?", example: "Morango" },
  allergyReactions: { label: "O que você sente" },
  eatingPattern: { label: "Seu jeito de comer" },
  dislikes: { label: "O que fica de fora?", example: "Azeitona e fígado" },
  exercises: { label: "Atividade física" },
  activities: { label: "Qual, e quantas vezes por semana?", example: "Caminhada 3 vezes, corda no sábado" },
  morning: { label: "Manhã", example: "Café com leite e pão francês" },
  lunch: { label: "Almoço", example: "Arroz, feijão, couve e ovo" },
  afternoon: { label: "Tarde", example: "Café e dois biscoitos" },
  evening: { label: "Noite", example: "Pão com ovo" },
  sleep: { label: "Como você tem dormido" },
  message: { label: "Seu recado", example: "Trabalho à noite e durmo de dia" },
};

/** A dica de `medications`. No on-line não há para onde levar a caixa. */
export const medicationHint: Record<Mode, string> = {
  in_person: "Não lembra o nome? Leve a caixa no dia.",
  online: "Não lembra o nome? Deixe a caixa por perto no dia.",
};

/** Quem respondeu "Não sei" ainda não sabe quais: a lista vira palpite. */
export const suspectedFoodsLabel = "Desconfia de alguma?";
