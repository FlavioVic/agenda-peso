import { and, asc, eq, gte, lt } from "drizzle-orm";
import type { Agenda, Interval, Rules } from "@/domain/scheduling/availability";
import { addDays, type Day, DAY_MINUTES, fromInstant, toInstant } from "@/domain/scheduling/time";
import type { Database } from "./client";
import { appointments, blocks, intakes, services, settings, workingHours } from "./schema";

/** A conexão comum ou uma transação aberta. */
export type Executor = Pick<Database, "select" | "insert" | "update" | "delete" | "execute" | "transaction">;

export type Service = typeof services.$inferSelect;
export type AppointmentMode = (typeof appointments.$inferSelect)["mode"];

export interface AppointmentView extends Interval {
  id: string;
  code: string;
  day: Day;
  mode: AppointmentMode;
  status: "confirmed" | "cancelled";
  serviceId: string;
  serviceName: string;
  patientName: string;
  patientPhone: string;
  patientEmail: string | null;
  isNew: boolean;
  hasIntake: boolean;
}

export interface BlockView extends Interval {
  id: string;
  fromDay: Day;
  toDay: Day;
  reason: string;
}

export const listServices = (tx: Executor): Promise<Service[]> => tx.select().from(services).orderBy(asc(services.position));

export async function loadRules(tx: Executor): Promise<Rules> {
  const [[row], periods] = await Promise.all([
    tx.select().from(settings),
    tx.select().from(workingHours).orderBy(asc(workingHours.startMinute)),
  ]);
  if (!row) throw new Error("A agenda não foi configurada. Rode npm run db:seed.");
  const hours: Record<number, Interval[]> = {};
  for (const period of periods) {
    (hours[period.weekday] ??= []).push({ start: period.startMinute, end: period.endMinute });
  }
  const { bufferMinutes, minNoticeMinutes, changeNoticeMinutes, horizonDays } = row;
  return { hours, bufferMinutes, minNoticeMinutes, changeNoticeMinutes, horizonDays };
}

export async function listBlocks(tx: Executor, fromDay: Day, toDay?: Day): Promise<BlockView[]> {
  const rows = await tx
    .select()
    .from(blocks)
    .where(and(gte(blocks.toDay, fromDay), toDay ? lt(blocks.fromDay, addDays(toDay, 1)) : undefined))
    .orderBy(asc(blocks.fromDay), asc(blocks.startMinute));
  return rows.map(({ startMinute, endMinute, ...row }) => ({ ...row, start: startMinute, end: endMinute }));
}

const appointmentQuery = (tx: Executor) =>
  tx
    .select({ appointment: appointments, serviceName: services.name, intakeId: intakes.appointmentId })
    .from(appointments)
    .innerJoin(services, eq(services.id, appointments.serviceId))
    .leftJoin(intakes, eq(intakes.appointmentId, appointments.id));

type AppointmentRow = Awaited<ReturnType<typeof appointmentQuery>>[number];

function toView({ appointment, serviceName, intakeId }: AppointmentRow): AppointmentView {
  const { startsAt, endsAt, seenAt, createdAt: _createdAt, ...rest } = appointment;
  const { day, minutes: start } = fromInstant(startsAt);
  const end = start + Math.round((endsAt.getTime() - startsAt.getTime()) / 60_000);
  return { ...rest, day, start, end, serviceName, isNew: !seenAt, hasIntake: intakeId !== null };
}

export async function findAppointment(tx: Executor, key: { id: string } | { code: string }): Promise<AppointmentView | null> {
  const condition = "id" in key ? eq(appointments.id, key.id) : eq(appointments.code, key.code);
  const [row] = await appointmentQuery(tx).where(condition);
  return row ? toView(row) : null;
}

export async function listAppointments(tx: Executor, fromDay: Day, toDay: Day): Promise<AppointmentView[]> {
  const rows = await appointmentQuery(tx)
    .where(and(gte(appointments.startsAt, toInstant(fromDay, 0)), lt(appointments.startsAt, toInstant(toDay, DAY_MINUTES))))
    .orderBy(asc(appointments.startsAt));
  return rows.map(toView);
}

/** Tudo o que as regras de horário precisam saber sobre um intervalo de dias. */
export async function loadAgenda(tx: Executor, fromDay: Day, toDay: Day): Promise<Agenda> {
  const [rules, booked, blocked] = await Promise.all([loadRules(tx), listAppointments(tx, fromDay, toDay), listBlocks(tx, fromDay, toDay)]);
  return { rules, booked: booked.filter((item) => item.status === "confirmed"), blocks: blocked };
}
