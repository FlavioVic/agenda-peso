import type { PatientListItem } from "@/application/contracts";

export type Known = Pick<PatientListItem, "id" | "name" | "phone" | "lastVisit">;

/** De quem a ficha mandou marcar. Só na memória: nome e WhatsApp não entram no endereço nem no histórico do navegador. */
let waiting: Known | null = null;

export const called = {
  leave(person: Known) {
    waiting = person;
  },
  /** Vale uma vez: a semana aberta depois, pelo menu, abre vazia. */
  take(): Known | null {
    const person = waiting;
    waiting = null;
    return person;
  },
};
