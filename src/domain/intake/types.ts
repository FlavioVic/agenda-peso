export interface Entry {
  name?: string;
  detail?: string;
}

export interface Meal {
  eaten?: "Fiz" | "Não fiz";
  time?: string;
  place?: string;
  food?: string;
}

export type AnswerValue = string | string[] | Entry[] | Record<string, string> | Record<string, Meal>;
export type Answers = Record<string, AnswerValue | undefined>;

interface BaseField {
  id: string;
  /** Pergunta feita ao paciente. */
  label: string;
  hint?: string;
  /** Título curto da tela, quando a pergunta abre uma. Sem ele, vale o `label`. */
  title?: string;
  /**
   * Cada pergunta abre a própria tela, e as condicionais aparecem junto da anterior.
   * "same" junta uma pergunta comum à anterior; "own" dá tela própria a uma condicional.
   */
  screen?: "same" | "own";
  /** Rótulo curto usado no resumo do nutricionista. */
  short: string;
  required?: boolean;
  /** Condição para a pergunta aparecer. */
  when?: (answers: Answers) => boolean;
}

export interface TextField extends BaseField {
  kind: "text" | "longtext" | "date" | "time";
}

export interface NumberField extends BaseField {
  kind: "number";
  unit: string;
  min: number;
  max: number;
}

export interface ChoiceField extends BaseField {
  kind: "single";
  options: readonly string[];
  /** Mostra as figuras da escala de Bristol ao lado das opções. */
  illustrated?: boolean;
}

export interface MultiField extends BaseField {
  kind: "multiple";
  options: readonly string[];
  /** Opção que desmarca todas as outras, como "Nenhum destes". */
  exclusive?: string;
}

export interface ScaleField extends BaseField {
  kind: "scale";
  ends: readonly [string, string];
}

export interface EntriesField extends BaseField {
  kind: "entries";
  name: { label: string; placeholder: string };
  detail: { label: string; placeholder: string };
}

export interface MealsField extends BaseField {
  kind: "meals";
}

export interface FrequencyField extends BaseField {
  kind: "frequency";
  foods: readonly { id: string; label: string }[];
}

export type Field = TextField | NumberField | ChoiceField | MultiField | ScaleField | EntriesField | MealsField | FrequencyField;

export interface Step {
  title: string;
  fields: Field[];
}
