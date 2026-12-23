import { list, text } from "./answers";
import type { Answers, Step } from "./types";

export const YES_NO = ["Sim", "Não"] as const;
export const FREQUENCIES = ["Nunca", "1–2", "3–4", "5–6", "Todo dia"] as const;

export const MEALS = [
  { id: "breakfast", label: "Café da manhã" },
  { id: "morningSnack", label: "Lanche da manhã" },
  { id: "lunch", label: "Almoço" },
  { id: "afternoonSnack", label: "Lanche da tarde" },
  { id: "dinner", label: "Jantar" },
  { id: "supper", label: "Ceia" },
] as const;

export const STAPLE_FOODS = [
  { id: "beans", label: "Feijão, lentilha, grão-de-bico" },
  { id: "fruit", label: "Frutas frescas (sem contar suco)" },
  { id: "vegetables", label: "Verduras e legumes" },
  { id: "starches", label: "Arroz, massas, pães, mandioca" },
  { id: "protein", label: "Carnes, peixes ou ovos" },
  { id: "dairy", label: "Leite, queijo ou iogurte" },
  { id: "nuts", label: "Castanhas e sementes" },
] as const;

export const ULTRA_PROCESSED_FOODS = [
  { id: "sausages", label: "Hambúrguer e embutidos (presunto, salsicha)" },
  { id: "softDrinks", label: "Refrigerante, suco de caixinha ou em pó" },
  { id: "savorySnacks", label: "Macarrão instantâneo, salgadinho, biscoito salgado" },
  { id: "sweets", label: "Biscoito recheado, doces, balas" },
  { id: "fastFood", label: "Fritura, fast-food ou delivery" },
] as const;

export const BRISTOL = [
  "Tipo 1: Bolinhas duras e separadas",
  "Tipo 2: Alongada, com caroços",
  "Tipo 3: Alongada, com rachaduras",
  "Tipo 4: Alongada, lisa e macia",
  "Tipo 5: Pedaços macios e separados",
  "Tipo 6: Pastosa, sem forma definida",
  "Tipo 7: Líquida, sem pedaços",
] as const;

export const FOOD_RELATIONSHIP = {
  binge: "Comi muito e senti que perdi o controle",
  fasting: "Fiquei muito tempo sem comer para compensar",
  purging: "Usei vômito, laxante ou diurético para controlar o peso",
  guilt: "Senti muita culpa depois de comer",
  talk: "Prefiro falar na consulta",
} as const;

export const NONE_OF_CONDITIONS = "Nenhum destes";
const NO_ONE = "Ninguém, que eu saiba";
const TALK_LATER = "Prefiro falar na consulta";

const is = (id: string, value: string) => (answers: Answers) => text(answers, id) === value;
const includes = (id: string, value: string) => (answers: Answers) => list(answers, id).includes(value);
/** Respondeu a lista com algo além da opção "nenhum". */
const some = (id: string, none: string) => (answers: Answers) => list(answers, id).length > 0 && !list(answers, id).includes(none);

const mayMenstruate = (answers: Answers) => !!text(answers, "sexAtBirth") && text(answers, "sexAtBirth") !== "Masculino";
const sharesMeasures = is("shareMeasures", "Sim");
const hasFoodAllergy = (answers: Answers) => !!text(answers, "allergy") && text(answers, "allergy") !== "Não";
const weightChanged = (answers: Answers) => sharesMeasures(answers) && ["Emagreci", "Engordei"].includes(text(answers, "weightChange"));

/** O formulário inteiro é este dado. A tela, a validação e o resumo são derivados dele. */
export const STEPS: Step[] = [
  {
    title: "Você",
    screens: [
      {
        title: "Vamos começar por você",
        fields: [
          { id: "name", kind: "text", label: "Nome completo", short: "Nome", required: true },
          { id: "nickname", kind: "text", label: "Como prefere que chamem você?", short: "Prefere ser chamado(a) de" },
          { id: "birthDate", kind: "date", label: "Data de nascimento", short: "Nascimento", required: true },
          {
            id: "sexAtBirth",
            kind: "single",
            label: "Sexo atribuído ao nascer",
            hint: "Usado em cálculos e em perguntas de saúde.",
            short: "Sexo ao nascer",
            required: true,
            options: ["Feminino", "Masculino", "Intersexo", TALK_LATER],
          },
        ],
      },
      {
        title: "Seu dia a dia",
        fields: [
          { id: "occupation", kind: "text", label: "Com o que você trabalha ou estuda?", short: "Ocupação" },
          {
            id: "household",
            kind: "multiple",
            label: "Com quem você mora?",
            short: "Mora com",
            exclusive: "Só",
            options: ["Parceiro(a)", "Filhos", "Pais", "Amigos ou colegas", "Outros parentes"],
          },
        ],
      },
    ],
  },
  {
    title: "Objetivo",
    screens: [
      {
        title: "O que trouxe você até aqui?",
        fields: [
          {
            id: "goals",
            kind: "multiple",
            label: "O que você busca?",
            hint: "Marque quantos quiser.",
            short: "Busca",
            required: true,
            options: [
              "Emagrecer",
              "Ganhar massa muscular",
              "Ganhar peso",
              "Cuidar de uma doença",
              "Melhorar exames",
              "Melhorar a digestão",
              "Ter mais energia",
              "Melhorar no esporte",
              "Comer melhor sem dieta",
              "Gestação ou pós-parto",
              "Outro",
            ],
          },
          { id: "otherGoal", kind: "text", label: "Qual outro objetivo?", short: "Outro objetivo", when: includes("goals", "Outro") },
          { id: "motivation", kind: "longtext", label: "Por que isso é importante para você agora?", short: "Motivação" },
        ],
      },
      {
        title: "O que você já tentou",
        fields: [
          {
            id: "sawNutritionist",
            kind: "single",
            label: "Já se consultou com nutricionista?",
            short: "Já foi a nutricionista",
            options: YES_NO,
          },
          {
            id: "previousCare",
            kind: "longtext",
            label: "Como foi? O que ajudou e o que atrapalhou?",
            short: "Experiência anterior",
            when: is("sawNutritionist", "Sim"),
          },
          { id: "selfDiet", kind: "single", label: "Já fez dieta por conta própria?", short: "Dieta por conta própria", options: YES_NO },
          {
            id: "previousDiets",
            kind: "text",
            label: "Quais dietas e o que aconteceu depois?",
            short: "Dietas feitas",
            when: is("selfDiet", "Sim"),
          },
          {
            id: "confidence",
            kind: "scale",
            label: "Hoje, quanta confiança você tem de que consegue mudar?",
            short: "Confiança em mudar",
            ends: ["Nenhuma", "Total"],
          },
        ],
      },
    ],
  },
  {
    title: "Saúde",
    screens: [
      {
        title: "Sua saúde",
        fields: [
          {
            id: "conditions",
            kind: "multiple",
            label: "Você tem ou já teve algum destes?",
            short: "Condições",
            exclusive: NONE_OF_CONDITIONS,
            options: [
              "Pressão alta",
              "Diabetes",
              "Pré-diabetes",
              "Colesterol ou triglicérides altos",
              "Problema de tireoide",
              "Doença do coração",
              "Doença renal",
              "Gordura no fígado ou doença hepática",
              "Gastrite, refluxo ou úlcera",
              "Doença celíaca",
              "Doença inflamatória intestinal",
              "Síndrome do intestino irritável",
              "Anemia",
              "Gota",
              "Câncer (atual ou passado)",
              "Ansiedade ou depressão",
              "Outra",
            ],
          },
          {
            id: "conditionDetails",
            kind: "longtext",
            label: "Conte um pouco: desde quando e como está o tratamento?",
            short: "Detalhes",
            when: some("conditions", NONE_OF_CONDITIONS),
          },
          { id: "surgery", kind: "single", label: "Já fez alguma cirurgia?", short: "Cirurgia", options: YES_NO },
          {
            id: "surgeryDetails",
            kind: "text",
            label: "Qual cirurgia e em que ano?",
            hint: "Conte também se foi bariátrica.",
            short: "Qual cirurgia",
            when: is("surgery", "Sim"),
          },
        ],
      },
      {
        title: "Exames e ciclo",
        fields: [
          {
            id: "recentExams",
            kind: "single",
            label: "Fez exame de sangue nos últimos 6 meses?",
            short: "Exame recente",
            options: ["Sim", "Não", "Não lembro"],
          },
          {
            id: "examResults",
            kind: "longtext",
            label: "Algum resultado veio alterado?",
            hint: "Se puder, leve os exames à consulta.",
            short: "Resultados alterados",
            when: is("recentExams", "Sim"),
          },
          {
            id: "pregnancy",
            kind: "single",
            label: "Alguma destas situações vale para você?",
            short: "Gestação e amamentação",
            options: ["Gestante", "Tentando engravidar", "Amamentando", "Nenhuma", TALK_LATER],
            when: mayMenstruate,
          },
          {
            id: "pregnancyWeeks",
            kind: "number",
            label: "Com quantas semanas de gestação?",
            short: "Semanas de gestação",
            unit: "semanas",
            min: 1,
            max: 43,
            when: (answers) => mayMenstruate(answers) && text(answers, "pregnancy") === "Gestante",
          },
          {
            id: "menstruation",
            kind: "single",
            label: "Como está sua menstruação?",
            short: "Menstruação",
            options: ["Regular", "Irregular", "Não menstruo", TALK_LATER],
            when: (answers) => mayMenstruate(answers) && text(answers, "pregnancy") !== "Gestante",
          },
        ],
      },
      {
        title: "Saúde da família",
        intro: "Pense em pais, irmãos e avós.",
        fields: [
          {
            id: "familyHistory",
            kind: "multiple",
            label: "Alguém da família tem ou teve?",
            short: "Histórico familiar",
            exclusive: NO_ONE,
            options: [
              "Pressão alta",
              "Diabetes",
              "Colesterol alto",
              "Infarto ou AVC",
              "Obesidade",
              "Câncer",
              "Problema de tireoide",
              "Doença renal",
              "Doença celíaca",
              "Outra",
            ],
          },
          { id: "familyDetails", kind: "text", label: "Quem e o quê?", short: "Quem na família", when: some("familyHistory", NO_ONE) },
        ],
      },
    ],
  },
  {
    title: "Remédios e alergias",
    screens: [
      {
        title: "O que você toma",
        fields: [
          {
            id: "takesMedication",
            kind: "single",
            label: "Usa algum remédio hoje?",
            hint: "Inclua anticoncepcional e os de uso eventual.",
            short: "Usa remédio",
            required: true,
            options: YES_NO,
          },
          {
            id: "medications",
            kind: "entries",
            label: "Quais remédios?",
            short: "Remédios",
            name: { label: "Nome", placeholder: "Ex.: losartana" },
            detail: { label: "Dose e horário", placeholder: "Ex.: 50 mg, de manhã" },
            when: is("takesMedication", "Sim"),
          },
          {
            id: "takesSupplements",
            kind: "single",
            label: "Usa suplemento, vitamina, chá ou fitoterápico?",
            short: "Usa suplemento",
            options: YES_NO,
          },
          {
            id: "supplements",
            kind: "entries",
            label: "Quais suplementos?",
            short: "Suplementos",
            name: { label: "Nome", placeholder: "Ex.: creatina" },
            detail: { label: "Quantidade e quem indicou", placeholder: "Ex.: 3 g por dia, por conta própria" },
            when: is("takesSupplements", "Sim"),
          },
        ],
      },
      {
        title: "O que não pode ir ao prato",
        fields: [
          {
            id: "allergy",
            kind: "single",
            label: "Tem alergia a algum alimento?",
            short: "Alergia alimentar",
            required: true,
            options: ["Sim", "Não", "Suspeito que sim"],
          },
          { id: "allergyFoods", kind: "text", label: "A quais alimentos?", short: "Alergia a", required: true, when: hasFoodAllergy },
          {
            id: "allergyReactions",
            kind: "multiple",
            label: "O que acontece quando você come?",
            short: "Reação",
            exclusive: "Não sei",
            options: ["Coceira ou manchas", "Inchaço na boca ou no rosto", "Falta de ar", "Desmaio", "Vômito ou diarreia"],
            when: hasFoodAllergy,
          },
          {
            id: "intolerances",
            kind: "multiple",
            label: "Algum destes costuma fazer mal a você?",
            short: "Intolerâncias relatadas",
            exclusive: "Nenhum",
            options: ["Leite e derivados", "Trigo ou glúten", "Feijões", "Café", "Pimenta", "Outro"],
          },
          {
            id: "intoleranceDetails",
            kind: "text",
            label: "O que você sente, e com que quantidade?",
            short: "Sintomas com esses alimentos",
            when: some("intolerances", "Nenhum"),
          },
          {
            id: "eatingPattern",
            kind: "multiple",
            label: "Segue algum jeito próprio de comer?",
            short: "Padrão alimentar",
            exclusive: "Como de tudo",
            options: ["Vegetariano", "Vegano", "Sem carne vermelha", "Restrição religiosa", "Sem glúten", "Sem lactose", "Outro"],
          },
          { id: "aversions", kind: "text", label: "O que você não come de jeito nenhum?", short: "Aversões" },
        ],
      },
    ],
  },
  {
    title: "Rotina e sono",
    screens: [
      {
        title: "Seu sono",
        fields: [
          { id: "bedtime", kind: "time", label: "A que horas costuma dormir?", short: "Dorme às" },
          { id: "wakeTime", kind: "time", label: "E acordar?", short: "Acorda às" },
          {
            id: "sleepQuality",
            kind: "single",
            label: "Como é a qualidade do sono?",
            short: "Qualidade do sono",
            options: ["Boa", "Mais ou menos", "Ruim"],
          },
          {
            id: "shiftWork",
            kind: "single",
            label: "Trabalha à noite ou em turnos?",
            short: "Trabalho noturno ou em turnos",
            options: YES_NO,
          },
          {
            id: "shiftDetails",
            kind: "text",
            label: "Como é a escala? O que você come no turno?",
            short: "Escala",
            when: is("shiftWork", "Sim"),
          },
        ],
      },
      {
        title: "Estresse, álcool e cigarro",
        intro: "Sem julgamento: isso ajuda a montar um plano que caiba na sua vida.",
        fields: [
          {
            id: "stress",
            kind: "scale",
            label: "Qual o seu nível de estresse nas últimas semanas?",
            short: "Estresse",
            ends: ["Nenhum", "Muito alto"],
          },
          {
            id: "alcohol",
            kind: "single",
            label: "Com que frequência bebe álcool?",
            short: "Álcool",
            options: ["Não bebo", "Até 1 vez por mês", "2 a 4 vezes por mês", "2 a 3 vezes por semana", "4 ou mais por semana"],
          },
          {
            id: "alcoholDetails",
            kind: "text",
            label: "O que e quanto costuma beber no dia?",
            short: "Tipo e quantidade de álcool",
            when: (answers) => !!text(answers, "alcohol") && text(answers, "alcohol") !== "Não bebo",
          },
          { id: "smoking", kind: "single", label: "Fuma ou usa vape?", short: "Cigarro ou vape", options: ["Não", "Já fumei", "Sim"] },
          {
            id: "smokingDetails",
            kind: "text",
            label: "Quanto por dia?",
            short: "Quantidade de cigarro ou vape",
            when: is("smoking", "Sim"),
          },
        ],
      },
    ],
  },
  {
    title: "Movimento",
    screens: [
      {
        title: "Como seu corpo se mexe",
        fields: [
          { id: "exercises", kind: "single", label: "Faz atividade física hoje?", short: "Atividade física", options: YES_NO },
          {
            id: "activities",
            kind: "entries",
            label: "Quais atividades?",
            short: "Atividades",
            name: { label: "Atividade", placeholder: "Ex.: caminhada" },
            detail: { label: "Vezes por semana, duração e horário", placeholder: "Ex.: 3 vezes, 40 min, à noite" },
            when: is("exercises", "Sim"),
          },
          {
            id: "workoutFood",
            kind: "text",
            label: "Come algo antes ou depois do treino?",
            short: "Alimentação no treino",
            when: is("exercises", "Sim"),
          },
          {
            id: "exerciseBarriers",
            kind: "multiple",
            label: "O que mais dificulta?",
            short: "Barreiras",
            options: ["Tempo", "Cansaço", "Dor ou lesão", "Dinheiro", "Não gosto", "Falta de lugar"],
            when: is("exercises", "Não"),
          },
          {
            id: "sittingHours",
            kind: "single",
            label: "Quantas horas passa sentado(a) por dia?",
            short: "Tempo sentado(a)",
            options: ["Menos de 4", "4 a 8", "Mais de 8"],
          },
        ],
      },
    ],
  },
  {
    title: "Digestão",
    screens: [
      {
        title: "Intestino",
        intro: "Pode parecer estranho, mas ajuda bastante.",
        fields: [
          {
            id: "bowelFrequency",
            kind: "single",
            label: "Com que frequência você vai ao banheiro (cocô)?",
            short: "Frequência intestinal",
            options: [
              "Menos de 3 vezes por semana",
              "3 a 6 vezes por semana",
              "1 vez por dia",
              "2 a 3 vezes por dia",
              "Mais de 3 vezes por dia",
            ],
          },
          {
            id: "bristol",
            kind: "single",
            illustrated: true,
            label: "Qual mais se parece com o seu normal?",
            short: "Escala de Bristol",
            options: BRISTOL,
          },
          {
            id: "bloodInStool",
            kind: "single",
            label: "Já notou sangue nas fezes nos últimos meses?",
            short: "Sangue nas fezes",
            options: ["Sim", "Não", TALK_LATER],
          },
        ],
      },
      {
        title: "Estômago e água",
        fields: [
          {
            id: "digestiveSymptoms",
            kind: "multiple",
            label: "Sente algum destes com frequência?",
            short: "Sintomas digestivos",
            exclusive: "Nenhum",
            options: [
              "Azia ou queimação",
              "Estufamento",
              "Gases",
              "Náusea",
              "Vômito",
              "Dor na barriga",
              "Dificuldade para engolir",
              "Dificuldade para mastigar",
              "Pouco apetite",
            ],
          },
          {
            id: "digestiveDetails",
            kind: "text",
            label: "Quando aparece? Algum alimento piora?",
            short: "Quando aparece",
            when: some("digestiveSymptoms", "Nenhum"),
          },
          {
            id: "waterCups",
            kind: "number",
            label: "Quantos copos de água toma por dia?",
            hint: "Copo comum, de 200 ml.",
            short: "Água",
            unit: "copos",
            min: 0,
            max: 40,
          },
          { id: "coffee", kind: "text", label: "Toma café, chá-mate ou energético? Quanto? Com açúcar?", short: "Café e outras bebidas" },
        ],
      },
    ],
  },
  {
    title: "Comida no dia a dia",
    screens: [
      {
        title: "Como você come",
        fields: [
          {
            id: "whoCooks",
            kind: "multiple",
            label: "Quem prepara sua comida?",
            short: "Quem cozinha",
            options: ["Eu", "Alguém de casa", "Restaurante ou marmita", "Refeitório", "Delivery"],
          },
          {
            id: "mealCompany",
            kind: "single",
            label: "Na maior parte das vezes, come com alguém?",
            short: "Companhia",
            options: ["Com companhia", "Só", "Varia"],
          },
          {
            id: "screensAtMeals",
            kind: "single",
            label: "Costuma comer vendo TV, celular ou computador?",
            short: "Telas nas refeições",
            options: YES_NO,
          },
          {
            id: "eatingPace",
            kind: "single",
            label: "Como é o seu ritmo ao comer?",
            short: "Ritmo",
            options: ["Devagar", "Normal", "Rápido"],
          },
          { id: "favoriteFoods", kind: "text", label: "Quais comidas não podem faltar na sua vida?", short: "Comidas preferidas" },
          {
            id: "foodInsecurity",
            kind: "single",
            label: "Faltou dinheiro para comida nos últimos 3 meses?",
            short: "Faltou dinheiro para comida",
            options: ["Sim", "Não", "Prefiro não responder"],
          },
        ],
      },
      {
        title: "Você e a comida",
        intro: "Responda só o que quiser. Estas respostas não são um diagnóstico.",
        fields: [
          {
            id: "emotionalEating",
            kind: "multiple",
            label: "O que faz você comer sem estar com fome?",
            short: "Come sem fome por",
            exclusive: "Isso não acontece",
            options: ["Ansiedade", "Tédio", "Tristeza", "Cansaço", "Comemoração", "Comida por perto"],
          },
          {
            id: "foodRelationship",
            kind: "multiple",
            label: "Algum destes aconteceu nos últimos 3 meses?",
            short: "Relação com a comida",
            exclusive: "Nenhum destes",
            options: Object.values(FOOD_RELATIONSHIP),
          },
        ],
      },
    ],
  },
  {
    title: "O que vai ao prato",
    screens: [
      {
        title: "Ontem, do acordar ao dormir",
        intro: "Marque as refeições que fez e conte o que comeu e bebeu, com medidas de casa: colher, concha, copo, fatia.",
        fields: [{ id: "yesterday", kind: "meals", label: "Refeições de ontem", short: "Ontem" }],
      },
      {
        title: "Confira se faltou algo de ontem",
        fields: [
          {
            id: "forgotten",
            kind: "multiple",
            label: "Algum destes ficou de fora?",
            short: "Lembrou depois",
            exclusive: "Já contei tudo",
            options: ["Açúcar ou adoçante", "Óleo, azeite ou manteiga", "Molho", "Bebida", "Bala, doce ou chocolate", "Beliscos", "Álcool"],
          },
          {
            id: "forgottenDetails",
            kind: "text",
            label: "O que foi e quanto?",
            short: "Itens lembrados",
            when: some("forgotten", "Já contei tudo"),
          },
          { id: "typicalDay", kind: "single", label: "Ontem foi um dia comum?", short: "Dia comum", options: YES_NO },
          {
            id: "typicalDayDetails",
            kind: "text",
            label: "O que foi diferente? E no fim de semana?",
            short: "O que muda",
            when: is("typicalDay", "Não"),
          },
        ],
      },
      {
        title: "Em uma semana comum",
        intro: "Quantos dias por semana você come cada grupo?",
        fields: [
          { id: "stapleFrequency", kind: "frequency", label: "Base da alimentação", short: "Base da alimentação", foods: STAPLE_FOODS },
        ],
      },
      {
        title: "E destes aqui?",
        intro: "Quantos dias por semana? Vale a resposta sincera.",
        fields: [
          {
            id: "ultraProcessedFrequency",
            kind: "frequency",
            label: "Ultraprocessados e frituras",
            short: "Ultraprocessados e frituras",
            foods: ULTRA_PROCESSED_FOODS,
          },
        ],
      },
    ],
  },
  {
    title: "Medidas e recado",
    screens: [
      {
        title: "Suas medidas",
        intro: "Se preferir, deixe para a consulta.",
        fields: [
          {
            id: "shareMeasures",
            kind: "single",
            label: "Quer informar peso e altura agora?",
            short: "Medidas",
            options: ["Sim", "Prefiro na consulta"],
          },
          {
            id: "weight",
            kind: "number",
            label: "Peso atual (kg)",
            short: "Peso (relatado)",
            unit: "kg",
            min: 25,
            max: 400,
            when: sharesMeasures,
          },
          {
            id: "height",
            kind: "number",
            label: "Altura (cm)",
            hint: "Em centímetros. Ex.: 168",
            short: "Altura (relatada)",
            unit: "cm",
            min: 100,
            max: 230,
            when: sharesMeasures,
          },
          {
            id: "weightChange",
            kind: "single",
            label: "Seu peso mudou nos últimos 6 meses?",
            short: "Mudança em 6 meses",
            options: ["Não", "Emagreci", "Engordei", "Não sei"],
            when: sharesMeasures,
          },
          {
            id: "weightChangeKg",
            kind: "number",
            label: "Quantos quilos, mais ou menos?",
            short: "Quanto mudou",
            unit: "kg",
            min: 0.1,
            max: 150,
            when: weightChanged,
          },
          {
            id: "weightChangeIntended",
            kind: "single",
            label: "Foi de propósito?",
            short: "Mudança de propósito",
            options: YES_NO,
            when: weightChanged,
          },
          {
            id: "waist",
            kind: "number",
            label: "Cintura, se souber (cm)",
            short: "Cintura (relatada)",
            unit: "cm",
            min: 40,
            max: 250,
            when: sharesMeasures,
          },
        ],
      },
      {
        title: "Para fechar",
        fields: [
          {
            id: "fears",
            kind: "text",
            label: "Tem algo que você teme ouvir ou que não quer no seu plano?",
            short: "Receios",
          },
          { id: "message", kind: "longtext", label: "Quer contar mais alguma coisa?", short: "Recado" },
        ],
      },
    ],
  },
];

export const SCREENS = STEPS.flatMap((step, stepIndex) => step.screens.map((screen) => ({ ...screen, stepIndex })));
export const FIELDS = SCREENS.flatMap((screen) => screen.fields);
