import type { Minutes, Mode, VisitKind } from "@/domain/scheduling/types";
import type { PersonId } from "./people";

export interface VisitPlan {
  who: PersonId;
  /** Em dias de atendimento: 0 é hoje, -1 é o anterior. */
  workday: number;
  at: Minutes;
  kind: VisitKind;
  mode?: Mode;
  /** Sem isto, a que já passou foi atendida e a que vem está confirmada. */
  outcome?: "no_show" | "unresolved" | "cancelled_by_patient" | "cancelled_by_practice";
  note?: string;
  /** O que ficou combinado, um por linha. */
  agreed?: string[];
  measured?: { values: Record<string, number>; method: string };
  /** O paciente mexeu há pouco. Em `rescheduled`, `from` é o dia em que ela estava. */
  news?: { change: "booked" } | { change: "rescheduled"; from: number };
  /** O nutricionista marcou fora do expediente. */
  fitIn?: true;
  /** Primeira consulta de quem já veio uma vez: as respostas são outras. */
  comesBack?: true;
  /** O que o nutricionista deixou para trás na fila de avisos. */
  leftBehind?: "forgotten_reminder" | "unsent_message";
}

const hour = (hours: number, minutes = 0): Minutes => hours * 60 + minutes;

interface History {
  who: PersonId;
  at: Minutes;
  method: string;
  /** Da primeira consulta para a mais nova: dia, medidas e, em algumas, a anotação e o que ficou combinado. */
  visits: [workday: number, values: Record<string, number>, note?: string, agreed?: string[]][];
}

const HISTORIES: History[] = [
  {
    who: "joel",
    at: hour(10),
    method: "Balança e fita do consultório",
    visits: [
      [
        -153,
        { weight: 94.2, waist: 108 },
        "Veio com a esposa, Neide. Almoça fora todo dia. Glicose de manhã entre 150 e 180.",
      ],
      [-132, { weight: 93.1, waist: 107 }],
      [-111, { weight: 92.6, waist: 106.5 }],
      [
        -90,
        { weight: 91, waist: 105 },
        "Trocou o refrigerante do almoço por água com gás. Sentiu tremor uma tarde, sem lanche.",
      ],
      [-69, { weight: 90.4, waist: 104.5 }],
      [-48, { weight: 90.7, waist: 104.5 }, "Mês de festas na família. Sem cobrança: voltamos ao lanche das 16h."],
      [-28, { weight: 89.5, waist: 103 }],
      [
        -13,
        { weight: 88.9, waist: 102.5 },
        "Nenhum tremor desde o último retorno. Anda mais animado: voltou a jogar dominó na praça.",
        ["Feijão todo dia no almoço", "Lanche das 16h na mochila", "Trazer o exame novo"],
      ],
    ],
  },
  {
    who: "otavio",
    at: hour(11),
    method: "Bioimpedância",
    visits: [
      [
        -110,
        { weight: 101.3, muscleMass: 36.8 },
        "Quatro anos da cirurgia. Come rápido entre um cliente e outro e passa mal com carne vermelha.",
      ],
      [-89, { weight: 100.1, muscleMass: 36.9 }],
      [-68, { weight: 99.4, muscleMass: 37.4 }],
      [-47, { weight: 98.2, muscleMass: 37.3 }, "Refeições em 20 minutos, com o alarme do celular. Está funcionando."],
      [-26, { weight: 97.9, muscleMass: 37.9 }],
      [
        -11,
        { weight: 97.2, muscleMass: 38.1 },
        "Tolerou frango desfiado e peixe. Pedir ferritina e B12 ao médico antes do próximo retorno.",
      ],
    ],
  },
  {
    who: "amelia",
    at: hour(8, 30),
    method: "Balança e fita do consultório",
    visits: [
      [-93, { weight: 51.2, calf: 30.5 }, "Mora sozinha e pulava o jantar. Quer voltar a cozinhar para as amigas."],
      [-72, { weight: 51.8, calf: 30.5 }],
      [-51, { weight: 52.6, calf: 31 }],
      [-30, { weight: 53.1, calf: 31.2 }],
      [
        -9,
        { weight: 53.9, calf: 31.6 },
        "Jantou todos os dias da semana. Faz a sopa no domingo e congela em potes pequenos.",
        ["Jantar com calma, à mesa", "Um ovo ou um pedaço de frango na sopa"],
      ],
    ],
  },
  {
    who: "wesley",
    at: hour(11),
    method: "Dobras cutâneas",
    visits: [
      [-70, { weight: 79.6, bodyFat: 19.4 }, "Treina para a primeira meia maratona, em cinco meses."],
      [-48, { weight: 79.1, bodyFat: 18.8 }],
      [-27, { weight: 78.4, bodyFat: 18.1 }],
      [
        -6,
        { weight: 78.6, bodyFat: 17.6 },
        "Testou o gel no treino longo e deu enjoo. Trocar por banana e água de coco.",
      ],
    ],
  },
  {
    who: "nilo",
    at: hour(15),
    method: "Bioimpedância",
    visits: [
      [
        -46,
        { weight: 68.3, muscleMass: 30.2 },
        "Trabalha de madrugada na padaria e dorme de tarde. O dia dele começa às 2h.",
      ],
      [-24, { weight: 68.9, muscleMass: 30.6 }],
      [
        -2,
        { weight: 69.4, muscleMass: 31.1 },
        "Leva marmita para o meio do turno. Próximo passo: comer antes de dormir, coisa leve.",
      ],
    ],
  },
  {
    who: "dalva",
    at: hour(16),
    method: "Balança e fita do consultório",
    visits: [
      [
        -142,
        { weight: 74.8, waist: 92 },
        "Trabalha em caixa de supermercado e come em pé. Queria começar pelo café da manhã.",
      ],
      [-121, { weight: 74.1, waist: 91 }],
      [-100, { weight: 73.6, waist: 90.5 }, "Vai cuidar da mãe por um tempo. Combinamos que ela volta quando der."],
    ],
  },
  {
    who: "samuel",
    at: hour(9),
    method: "Bioimpedância",
    visits: [
      [-65, { weight: 88, bodyFat: 27.9 }],
      [-43, { weight: 87.2, bodyFat: 27.1 }],
      [-22, { weight: 86.9, bodyFat: 26.8 }, "Parou de comprar biscoito para o carro. Leva castanha e maçã."],
    ],
  },
];

const PAST: VisitPlan[] = [
  { who: "edson", workday: -27, at: hour(14), kind: "first", note: "Aposentou há dois meses e perdeu os horários." },
  {
    who: "noemi",
    workday: -15,
    at: hour(9),
    kind: "first",
    note: "Cozinha para seis pessoas. Montamos o prato dela a partir da mesma panela.",
  },
  {
    who: "teresa",
    workday: -14,
    at: hour(14),
    kind: "first",
    note: "Exame de vitamina D baixa. Quer ideias de café da manhã sem pão.",
    agreed: ["Tapioca ou cuscuz com ovo de manhã", "Dez minutos de sol antes do almoço"],
  },
  {
    who: "marlene",
    workday: -12,
    at: hour(9),
    kind: "first",
    note: "Veio com a filha. Come couve no almoço quase todo dia: manter a mesma quantidade e avisar o cardiologista.",
  },
  {
    who: "jandira",
    workday: -10,
    at: hour(16),
    kind: "first",
    note: "Só consegue antes do trabalho. Próxima às 7h, combinado.",
  },
  {
    who: "rafael",
    workday: -8,
    at: hour(17),
    kind: "first",
    mode: "online",
    note: "Não cozinha e pede comida quase toda noite. Tem forno e nunca usou.",
    agreed: ["Três marmitas no domingo", "Arroz, frango e legumes de forno"],
  },
  { who: "edson", workday: -5, at: hour(15), kind: "return", outcome: "cancelled_by_patient" },
  {
    who: "gustavo",
    workday: -4,
    at: hour(10),
    kind: "first",
    outcome: "no_show",
    note: "Avisou às 10h20 que o pneu furou. Quer remarcar para a semana que vem.",
  },
  {
    who: "ivone",
    workday: -3,
    at: hour(10, 30),
    kind: "first",
    note: "Trouxe o exame impresso: LDL 148. Almoça por quilo e gosta. Trabalhamos a ordem do prato, sem tirar nada.",
    agreed: ["Começar o prato pela salada", "Peixe duas vezes na semana"],
  },
  { who: "vera", workday: -1, at: hour(14), kind: "first", outcome: "unresolved" },
  { who: "samuel", workday: -1, at: hour(16, 30), kind: "return", outcome: "unresolved" },
];

/** As duas que podem ser a próxima: uma primeira consulta e um retorno, os dois com coisa para ler antes. */
export const NEXT_CANDIDATES: Record<VisitKind, PersonId> = { first: "taina", return: "joel" };

const UPCOMING: VisitPlan[] = [
  { who: "livia", workday: 0, at: hour(15), kind: "first", mode: "online" },
  { who: "amelia", workday: 0, at: hour(11), kind: "return" },
  { who: "teresa", workday: 0, at: hour(16, 30), kind: "return" },
  { who: "patricia", workday: 1, at: hour(9), kind: "first", mode: "online", leftBehind: "forgotten_reminder" },
  { who: "otavio", workday: 1, at: hour(14), kind: "return" },
  { who: "jandira", workday: 2, at: hour(7), kind: "return", fitIn: true },
  { who: "priscila", workday: 2, at: hour(10), kind: "first" },
  { who: "cecilia", workday: 2, at: hour(15), kind: "first" },
  { who: "dalva", workday: 3, at: hour(11), kind: "first", comesBack: true },
  {
    who: "noemi",
    workday: 3,
    at: hour(17),
    kind: "return",
    outcome: "cancelled_by_practice",
    leftBehind: "unsent_message",
  },
  { who: "wesley", workday: 4, at: hour(11), kind: "return" },
  { who: "renan", workday: 4, at: hour(19), kind: "first", mode: "online" },
  { who: "davi", workday: 5, at: hour(11), kind: "first", mode: "online", news: { change: "rescheduled", from: 3 } },
  { who: "breno", workday: 5, at: hour(16), kind: "first" },
  { who: "helena", workday: 6, at: hour(10, 30), kind: "first", mode: "online" },
  { who: "sonia", workday: 7, at: hour(9, 30), kind: "first" },
  { who: "lucimar", workday: 8, at: hour(14), kind: "first", news: { change: "booked" } },
  { who: "marlene", workday: 9, at: hour(9), kind: "return" },
  { who: "nilo", workday: 11, at: hour(15), kind: "return" },
  { who: "rafael", workday: 13, at: hour(17, 30), kind: "return", mode: "online" },
];

const followUps = ({ who, at, method, visits }: History): VisitPlan[] =>
  visits.map(([workday, values, note, agreed], index) => ({
    who,
    workday,
    at,
    kind: index === 0 ? "first" : "return",
    measured: { values, method },
    ...(note === undefined ? {} : { note }),
    ...(agreed === undefined ? {} : { agreed }),
  }));

/** Em ordem de dia, porque o retorno é marcado no fim da consulta anterior. */
export const visitPlans = (next: VisitKind): VisitPlan[] => {
  const other: VisitKind = next === "first" ? "return" : "first";
  const tomorrow: VisitPlan = { who: NEXT_CANDIDATES[other], workday: 1, at: hour(10, 30), kind: other };
  return [...HISTORIES.flatMap(followUps), ...PAST, ...UPCOMING, tomorrow].sort((a, b) => a.workday - b.workday);
};
