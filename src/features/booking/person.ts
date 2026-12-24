import type { PatientError } from "@/application/contracts";
import { booking } from "@/content/booking";
import { isFullName, parseName } from "@/domain/patient/name";
import { parsePhone } from "@/domain/patient/phone";

export interface Person {
  name: string;
  /** Só dígitos, com DDD. */
  phone: string;
}

export type PersonProblems = Partial<Record<keyof Person, string>>;

/** O mesmo que o servidor confere, para a resposta vir sem esperar a rede. */
export function problemsOf({ name, phone }: Person): PersonProblems {
  const parsed = parseName(name);
  return {
    ...((!parsed || !isFullName(parsed)) && { name: booking.errors.invalid_name }),
    ...(!parsePhone(phone) && { phone: booking.errors.invalid_phone }),
  };
}

/** O que cada recusa pede da tela. */
export type Remedy =
  /** O campo errado, com a frase embaixo dele. */
  | { kind: "field"; field: keyof Person }
  /** Volta às horas, com o dia aberto. */
  | { kind: "agenda" }
  /** Por aqui não dá mais: a ação vira falar com o consultório. */
  | { kind: "talk" };

export const REMEDIES: Record<PatientError<"book">, Remedy> = {
  invalid_name: { kind: "field", field: "name" },
  invalid_phone: { kind: "field", field: "phone" },
  slot_taken: { kind: "agenda" },
  invalid_visit: { kind: "agenda" },
  too_many: { kind: "talk" },
};
