export type AnswerValue = string | string[];
export type Answers = Record<string, AnswerValue | undefined>;

interface BaseField {
  id: string;
  /** Pergunta feita ao paciente. */
  label: string;
  /** Dica de uma linha embaixo do título da tela. */
  hint?: string;
  placeholder?: string;
  /** Título da tela, quando a pergunta abre uma. Sem ele, vale o `label`. */
  title?: string;
  /**
   * Cada pergunta abre a própria tela, e as condicionais aparecem junto da anterior.
   * "same" junta uma pergunta comum à anterior; "own" dá tela própria a uma condicional.
   */
  screen?: "same" | "own";
  /** Rótulo curto usado no resumo e no PDF do nutricionista. */
  short: string;
  required?: boolean;
  /** Condição para a pergunta aparecer. */
  when?: (answers: Answers) => boolean;
}

export interface TextField extends BaseField {
  kind: "text" | "longtext" | "date";
}

export interface NumberField extends BaseField {
  kind: "number";
  unit: string;
  min: number;
  max: number;
}

/** Como a opção aparece para o paciente, quando o termo guardado e lido pelo nutricionista é mais técnico. */
type Spoken = Readonly<Record<string, string>>;

export interface ChoiceField extends BaseField {
  kind: "single";
  options: readonly string[];
  spoken?: Spoken;
}

export interface MultiField extends BaseField {
  kind: "multiple";
  options: readonly string[];
  spoken?: Spoken;
  /** Opção que desmarca todas as outras, como "Nenhum destes". */
  exclusive?: string;
}

export type Field = TextField | NumberField | ChoiceField | MultiField;

export interface Step {
  title: string;
  fields: Field[];
}
