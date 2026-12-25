import type { OptionOf } from "@/domain/intake/fields";

type Condition = OptionOf<"conditions">;

/**
 * A ordem em que se lê a lista de problemas de saúde. No domínio ela segue o relatório; aqui, o que mais gente tem vem
 * antes, e o que muda o que é seguro comer nunca fica escondido.
 */
const ORDER = [
  "none",
  "hypertension",
  "diabetes",
  "heart",
  "kidney",
  "high_cholesterol",
  "anxiety_depression",
  "liver",
  "celiac",
  "intestinal_disease",
  "food_distress",
  "bariatric",
  "cancer",
] as const satisfies readonly Condition[];

const place = (id: string) => (ORDER as readonly string[]).indexOf(id);

/** Fica atrás de "Ver mais": tireoide, pré-diabetes, gastrite, anemia e "Outro problema". */
export const isMild = (id: string) => place(id) < 0;

export const inReadingOrder = <Item extends { id: string }>(options: readonly Item[]): Item[] => [
  ...options.filter(({ id }) => !isMild(id)).sort((a, b) => place(a.id) - place(b.id)),
  ...options.filter(({ id }) => isMild(id)),
];
