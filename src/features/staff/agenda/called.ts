import type { PatientListItem } from "@/application/contracts";

export type Known = Pick<PatientListItem, "id" | "name" | "phone" | "lastVisit">;

/** Da ficha até a semana é um toque. Quem desistiu no caminho não pode aparecer num encaixe aberto muito depois. */
const LIFE = 60_000;

/** De quem a ficha mandou marcar. Só na memória: nome e WhatsApp não entram no endereço nem no histórico do navegador. */
let waiting: { person: Known; until: number } | null = null;

export const called = {
  leave(person: Known) {
    waiting = { person, until: Date.now() + LIFE };
  },
  /** Vale uma vez: a semana aberta depois, pelo menu, abre vazia. */
  take(): Known | null {
    const left = waiting;
    waiting = null;
    return left && Date.now() <= left.until ? left.person : null;
  },
};
