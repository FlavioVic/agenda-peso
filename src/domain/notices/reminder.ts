import type { Calendar } from "../scheduling/agenda";
import { lastOpening } from "../scheduling/openings";
import { addMinutes, instantOf, slotAt } from "../scheduling/time";
import type { Instant, Minutes, Slot } from "../scheduling/types";
import { daytimeOfSameDay, toDaytime } from "./daytime";

/** O que sobra para a pessoa ler e ainda poder mudar a consulta sozinha. */
const TIME_TO_REACT: Minutes = 12 * 60;

/**
 * Quem aperta enviar é o nutricionista, e ele não abre o painel no domingo. Por isso o lembrete não conta horas
 * corridas: vence na abertura do último dia de atendimento que comece antes do prazo do paciente com folga.
 * Nulo quando o consultório não atende em dia nenhum.
 */
export function reminderDue(calendar: Calendar, slot: Slot): Instant | null {
  const latest = addMinutes(instantOf(slot), -(calendar.rules.changeNoticeMinutes + TIME_TO_REACT));
  const opening = lastOpening(calendar, slotAt(latest));
  return opening && instantOf({ day: opening.day, start: daytimeOfSameDay(opening.start) });
}

/** Quem soube da hora nesse mesmo dia, ou depois, não precisa ser lembrado dela. */
export const isWorthReminding = (due: Instant, announcedAt: Instant) =>
  slotAt(due).day > slotAt(toDaytime(announcedAt)).day;
