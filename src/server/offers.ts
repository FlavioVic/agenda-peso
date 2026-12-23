import { availability, type Availability } from "@/domain/scheduling/availability";
import { addDays, type Day, diffDays, fromInstant, type Minutes } from "@/domain/scheduling/time";
import type { Actor } from "./appointments";
import { db } from "./db/client";
import { listServices, loadAgenda, loadRules, type Service } from "./db/queries";
import { ensureHolidays } from "./holidays";

/** O nutricionista enxerga além da janela aberta aos pacientes e não tem antecedência mínima. */
const PROFESSIONAL_DAYS = 120;
export const PROFESSIONAL_MAX_DAYS = 365;

/** `focusDay` é um dia pedido pelo nutricionista: a janela cresce até passar dele. */
async function openAgenda(actor: Actor, now: Date, focusDay?: Day) {
  const today = fromInstant(now).day;
  const rules = await loadRules(db());
  const focusDays = focusDay ? Math.min(diffDays(focusDay, today) + 31, PROFESSIONAL_MAX_DAYS) : 0;
  const days = actor === "patient" ? rules.horizonDays : Math.max(PROFESSIONAL_DAYS, focusDays);
  await ensureHolidays(db(), addDays(today, days), now);
  const agenda = await loadAgenda(db(), today, addDays(today, days));
  const noticeMinutes = actor === "patient" ? rules.minNoticeMinutes : 0;
  const slotsFor = (duration: Minutes, ignoreId?: string) => availability(agenda, today, days, duration, { now, noticeMinutes, ignoreId });
  return { rules, slotsFor };
}

export type OfferedService = Pick<Service, "id" | "name" | "description" | "durationMinutes" | "allowsOnline"> & {
  available: Availability;
};

/** Serviços com os horários livres de cada um, prontos para a tela. */
export async function offeredServices(actor: Actor, options: { now?: Date; focusDay?: Day } = {}) {
  const [{ rules, slotsFor }, services] = await Promise.all([
    openAgenda(actor, options.now ?? new Date(), options.focusDay),
    listServices(db()),
  ]);
  const offered: OfferedService[] = services.map(({ position: _position, ...service }) => ({
    ...service,
    available: slotsFor(service.durationMinutes),
  }));
  return { rules, services: offered };
}

/** Horários para onde uma consulta existente pode ir. */
export async function rescheduleOptions(actor: Actor, item: { id: string; start: Minutes; end: Minutes }, now = new Date()) {
  const { slotsFor } = await openAgenda(actor, now);
  return slotsFor(item.end - item.start, item.id);
}
