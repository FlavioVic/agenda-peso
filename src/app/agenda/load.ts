import { type Day, fromInstant, isDay } from "@/domain/scheduling/time";
import { db } from "@/server/db/client";
import { listAppointments, listBlocks, loadRules } from "@/server/db/queries";
import { ensureHolidays } from "@/server/holidays";
import type { AgendaData } from "./day-column";

export async function loadAgendaData(from: Day, to: Day): Promise<AgendaData & { cancelled: number }> {
  await ensureHolidays(db(), to);
  const [rules, all, blocks] = await Promise.all([loadRules(db()), listAppointments(db(), from, to), listBlocks(db(), from, to)]);
  const appointments = all.filter((item) => item.status === "confirmed");
  return { rules, blocks, appointments, cancelled: all.length - appointments.length };
}

/** Dia pedido no endereço, ou hoje quando ele falta ou não existe. */
export const dayFromQuery = (value: unknown, now = new Date()): Day => (isDay(value) ? value : fromInstant(now).day);
