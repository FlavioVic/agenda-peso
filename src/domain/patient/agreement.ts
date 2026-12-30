import type { Booked } from "../scheduling/agenda";
import { startsAt } from "../scheduling/appointment";
import type { Instant } from "../scheduling/types";

/** Cabe na tela de um celular: quem recebe vinte tarefas não faz nenhuma. */
export const AGREEMENT_LIMIT = 1_000;

/** Só se combina com quem veio. */
export const canAgree = (visit: Booked, now: Instant): boolean =>
  (visit.status === "confirmed" || visit.status === "completed") && startsAt(visit) <= now;

/** Cada linha escrita é um combinado. Linha vazia e o traço de quem gosta de lista não contam. */
export const agreementItems = (text: string): string[] =>
  text
    .split("\n")
    .map((line) => line.replace(/^\s*[-–•*]\s+/, "").trim())
    .filter((line) => line !== "");
