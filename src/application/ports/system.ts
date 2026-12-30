import type { Instant, Mode, Slot, Period } from "@/domain/scheduling/types";

/** Única fonte da hora no produto. */
export interface Clock {
  now(): Instant;
}

/** UUID aleatório, que não se adivinha nem se repete. */
export interface IdGenerator {
  next(): string;
}

export interface Sealed {
  keyId: string;
  /** Base64. */
  data: string;
}

/** Onde o texto mora. Entra na autenticação da cifra. */
export interface SealContext {
  table: string;
  id: string;
  version: number;
}

/**
 * Texto cifrado só abre no lugar para onde foi cifrado: mudar um byte ou copiar para outra linha faz `open` lançar.
 * Quem usa são os repositórios. Caso de uso nunca vê texto cifrado.
 */
export interface Cipher {
  seal(plain: string, context: SealContext): Promise<Sealed>;
  open(sealed: Sealed, context: SealContext): Promise<string>;
}

export interface CalendarEvent extends Slot, Period {
  /** O id da consulta, para o calendário atualizar o mesmo evento em vez de criar outro. */
  id: string;
  sequence: number;
  updatedAt: Instant;
  mode: Mode;
  place: string | null;
  cancelled: boolean;
}

/** Texto `.ics` pela RFC 5545, sem o link privado e sem dado de saúde. */
export interface CalendarFile {
  render(event: CalendarEvent): string;
}

/** Endereços que mudam entre o servidor e a demonstração, sempre prontos para abrir ou copiar. */
export interface Links {
  /** `/c#<token>`: o que vem depois do # não chega ao servidor. */
  privateLink(token: string): string;
  /** Onde quem já veio marca de novo. Igual para todos. */
  bookReturn: string;
  calendar(): Promise<string>;
  intakePdf(appointmentId: string): Promise<string>;
  staffVisit(appointmentId: string): string;
  /** O que se cola num assistente de IA. Nulo onde não há servidor para ele chamar. */
  connector: string | null;
}
