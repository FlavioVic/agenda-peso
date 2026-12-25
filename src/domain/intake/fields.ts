interface BaseField {
  /** Como o nutricionista lê, no painel e no PDF. A pergunta que o paciente lê mora em `src/content`. */
  label: string;
}

export interface ChoiceField extends BaseField {
  kind: "single" | "multiple";
  /** Do valor guardado para o termo que o nutricionista lê, na ordem em que a tela mostra. */
  options: Readonly<Record<string, string>>;
  /** Desmarca todas as outras. */
  exclusive?: string;
}

export interface TextField extends BaseField {
  /** `text` cabe em uma linha. `longtext` guarda as quebras de linha. */
  kind: "text" | "longtext";
  maxLength: number;
  /** Precisa de pelo menos uma letra. */
  isName?: boolean;
}

export interface NumberField extends BaseField {
  kind: "number";
  unit: string;
  min: number;
  max: number;
  decimals: number;
}

export interface DateField extends BaseField {
  kind: "date";
  maxAge: number;
}

export type Field = ChoiceField | TextField | NumberField | DateField;

export const isChoice = (field: Field): field is ChoiceField => "options" in field;

const LONG_TEXT = 1_000;

/** Tudo o que a anamnese sabe perguntar. Em que tela e quando cada campo aparece está em `questions.ts`. */
export const FIELDS = {
  goals: {
    kind: "multiple",
    label: "Objetivo",
    options: {
      eat_better: "Comer melhor",
      health: "Cuidar da saúde",
      lose_weight: "Perder peso",
      food_peace: "Relação com a comida",
      energy: "Ter mais disposição",
      improve_labs: "Melhorar exames",
      gain_muscle: "Ganhar massa muscular",
      gain_weight: "Ganhar peso",
      sports: "Desempenho esportivo",
      other: "Outro",
    },
  },
  otherGoal: { kind: "text", label: "Outro objetivo", maxLength: 120 },
  birthDate: { kind: "date", label: "Nascimento", maxAge: 120 },
  guardianName: { kind: "text", label: "Responsável", maxLength: 120, isName: true },
  sexAtBirth: {
    kind: "single",
    label: "Sexo ao nascer",
    options: { female: "Feminino", male: "Masculino", discuss: "Prefere falar na consulta" },
  },
  pregnancy: {
    kind: "single",
    label: "Gestação e amamentação",
    options: {
      pregnant: "Gestante",
      breastfeeding: "Amamentando",
      trying: "Tentando engravidar",
      none: "Nenhuma",
      unsure: "Não sabe ou prefere conversar",
    },
  },
  obstacles: {
    kind: "multiple",
    label: "O que atrapalha",
    exclusive: "none",
    options: {
      no_time: "Falta de tempo",
      irregular_hours: "Horário irregular",
      money: "Dinheiro",
      no_cooking: "Não cozinha",
      eating_out: "Come fora",
      weekends: "Fim de semana",
      off_hour_hunger: "Fome fora de hora",
      sweets: "Vontade de doce",
      anxiety: "Ansiedade",
      tiredness: "Cansaço",
      none: "Nada em especial",
    },
  },
  weight: { kind: "number", label: "Peso informado", unit: "kg", min: 25, max: 400, decimals: 1 },
  height: { kind: "number", label: "Altura informada", unit: "cm", min: 100, max: 230, decimals: 0 },
  conditions: {
    kind: "multiple",
    label: "Condições",
    exclusive: "none",
    options: {
      none: "Nenhuma destas",
      hypertension: "Hipertensão",
      diabetes: "Diabetes",
      prediabetes: "Pré-diabetes",
      high_cholesterol: "Dislipidemia",
      thyroid: "Tireoide",
      heart: "Doença cardíaca",
      kidney: "Doença renal",
      liver: "Doença hepática",
      reflux: "Gastrite ou refluxo",
      celiac: "Doença celíaca",
      intestinal_disease: "Doença intestinal",
      anemia: "Anemia",
      cancer: "Câncer",
      anxiety_depression: "Ansiedade ou depressão",
      food_distress: "Relação difícil com a comida",
      bariatric: "Cirurgia bariátrica",
      other: "Outra",
    },
  },
  conditionDetails: { kind: "text", label: "Detalhes", maxLength: 500 },
  takesMedication: { kind: "single", label: "Usa remédio ou suplemento", options: { yes: "Sim", no: "Não" } },
  medications: { kind: "longtext", label: "Remédios e suplementos", maxLength: LONG_TEXT },
  allergy: {
    kind: "single",
    label: "Alergia ou intolerância",
    options: { yes: "Sim", no: "Não", unsure: "Não sabe" },
  },
  allergyFoods: {
    kind: "multiple",
    label: "Alimentos",
    options: {
      milk: "Leite",
      egg: "Ovo",
      peanut: "Amendoim",
      nuts: "Castanhas",
      wheat: "Trigo e outros cereais com glúten",
      soy: "Soja",
      fish: "Peixe",
      shellfish: "Crustáceos e frutos do mar",
      other: "Outro",
    },
  },
  otherAllergyFood: { kind: "text", label: "Outro alimento", maxLength: 120 },
  allergyReactions: {
    kind: "multiple",
    label: "Reação",
    exclusive: "unsure",
    options: {
      breathing: "Falta de ar ou aperto na garganta",
      swelling: "Inchaço no rosto ou na boca (angioedema)",
      fainting: "Desmaio ou quase desmaio",
      skin: "Reação na pele",
      vomiting: "Vômito",
      diarrhea: "Dor abdominal ou diarreia",
      bloating: "Gases ou distensão",
      unsure: "Não lembra",
    },
  },
  eatingPattern: {
    kind: "multiple",
    label: "Jeito de comer",
    exclusive: "everything",
    options: {
      everything: "Come de tudo",
      vegetarian: "Vegetariano",
      vegan: "Vegano",
      low_carb: "Pouco carboidrato",
      fasting: "Jejum",
      religious: "Restrição religiosa",
    },
  },
  dislikes: { kind: "text", label: "Comidas que não come", maxLength: 300 },
  exercises: { kind: "single", label: "Atividade física", options: { yes: "Sim", no: "Não" } },
  activities: { kind: "text", label: "Qual e com que frequência", maxLength: 300 },
  morning: { kind: "longtext", label: "Manhã", maxLength: LONG_TEXT },
  lunch: { kind: "longtext", label: "Almoço", maxLength: LONG_TEXT },
  afternoon: { kind: "longtext", label: "Tarde", maxLength: LONG_TEXT },
  evening: { kind: "longtext", label: "Noite", maxLength: LONG_TEXT },
  sleep: { kind: "single", label: "Sono", options: { good: "Bom", fair: "Regular", poor: "Ruim" } },
  message: { kind: "longtext", label: "Recado", maxLength: LONG_TEXT },
} as const satisfies Record<string, Field>;

export type FieldId = keyof typeof FIELDS;

/** Campos de escolha, e as opções de cada um: `OptionOf<"allergy">` é `"yes" | "no" | "unsure"`. */
export type ChoiceId = { [Id in FieldId]: (typeof FIELDS)[Id] extends ChoiceField ? Id : never }[FieldId];
export type OptionOf<Id extends ChoiceId> = keyof (typeof FIELDS)[Id]["options"] & string;

export const FIELD_IDS = Object.keys(FIELDS) as FieldId[];

export const optionsOf = <Id extends ChoiceId>(id: Id) => Object.keys(FIELDS[id].options) as OptionOf<Id>[];
