import { ageOn } from "../scheduling/time";
import type { Day } from "../scheduling/types";
import type { ChoiceId, FieldId, OptionOf } from "./fields";
import type { Answers } from "./types";

/** O que se pode perguntar às respostas. Condições de tela e regras de atenção só enxergam isto. */
export interface Facts {
  /** Anos completos. Nulo sem data de nascimento. */
  age: number | null;
  /** Marcou alguma destas opções. */
  has<Id extends ChoiceId>(field: Id, ...options: OptionOf<Id>[]): boolean;
  /** Respondeu todos estes campos. */
  filled(...fields: FieldId[]): boolean;
}

export function factsFrom(answers: Answers, today: Day): Facts {
  return {
    // Calculada só quando alguém pergunta: assim o teste da ordem das telas vê quem depende do nascimento.
    get age() {
      const birthDate = answers.birthDate;
      return typeof birthDate === "string" ? ageOn(birthDate, today) : null;
    },
    has: (field, ...options) => {
      const chosen = [answers[field] ?? []].flat();
      return options.some((option) => chosen.includes(option));
    },
    filled: (...fields) => fields.every((field) => answers[field] !== undefined),
  };
}
