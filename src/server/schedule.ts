import { eq } from "drizzle-orm";
import { z } from "zod";
import { isDay, minutesUntil } from "@/domain/scheduling/time";
import { withAgendaLock } from "./agenda-lock";
import { db } from "./db/client";
import { type AppointmentView, type Executor, listAppointments } from "./db/queries";
import { blocks, services, settings, workingHours } from "./db/schema";

const minute = z.number().int().min(0).max(1440);
const interval = z.object({ start: minute, end: minute }).refine(({ start, end }) => start < end, "O fim precisa ser depois do início.");
const day = z.string().refine(isDay, "Confira a data.");

export const blockInput = z
  .object({ fromDay: day, toDay: day, start: minute, end: minute, reason: z.string().trim().max(60) })
  .refine((block) => block.fromDay <= block.toDay, "A data final vem antes da inicial.")
  .refine((block) => block.start < block.end, "O fim precisa ser depois do início.");

export type BlockInput = z.infer<typeof blockInput>;

/** Consultas futuras que ficariam dentro do bloqueio. */
async function appointmentsInside(tx: Executor, block: BlockInput, now: Date): Promise<AppointmentView[]> {
  const items = await listAppointments(tx, block.fromDay, block.toDay);
  return items.filter(
    (item) =>
      item.status === "confirmed" && item.start < block.end && block.start < item.end && minutesUntil(item.day, item.start, now) > 0,
  );
}

/**
 * Cria o bloqueio e devolve lista vazia. Se houver consultas no período, não cria nada e as devolve,
 * a menos que `confirmed`. Bloquear nunca cancela ninguém.
 */
export function createBlock(block: BlockInput, confirmed: boolean, now = new Date()): Promise<AppointmentView[]> {
  return withAgendaLock(async (tx) => {
    const inside = confirmed ? [] : await appointmentsInside(tx, block, now);
    if (inside.length > 0) return inside;
    const { start, end, ...days } = block;
    await tx.insert(blocks).values({ ...days, startMinute: start, endMinute: end });
    return [];
  });
}

export async function removeBlock(id: string) {
  await db().delete(blocks).where(eq(blocks.id, id));
}

export const scheduleInput = z.object({
  hours: z
    .array(z.object({ weekday: z.number().int().min(0).max(6), periods: z.array(interval).max(2) }))
    .refine(
      (days) => days.every(({ periods: [first, second] }) => !first || !second || first.end <= second.start),
      "O segundo período precisa começar depois do primeiro.",
    ),
  durations: z.record(z.string(), z.number().int().min(10).max(240)),
  bufferMinutes: z.number().int().min(0).max(120),
  minNoticeMinutes: z.number().int().min(0).max(10_080),
  changeNoticeMinutes: z.number().int().min(0).max(10_080),
  horizonDays: z.number().int().min(1).max(180),
});

export type ScheduleInput = z.infer<typeof scheduleInput>;

export async function saveSchedule({ hours, durations, ...rules }: ScheduleInput) {
  await withAgendaLock(async (tx) => {
    await tx.delete(workingHours);
    const periods = hours.flatMap(({ weekday, periods }) =>
      periods.map(({ start, end }) => ({ weekday, startMinute: start, endMinute: end })),
    );
    if (periods.length) await tx.insert(workingHours).values(periods);
    for (const [id, durationMinutes] of Object.entries(durations)) {
      await tx.update(services).set({ durationMinutes }).where(eq(services.id, id));
    }
    await tx.update(settings).set(rules);
  });
}
