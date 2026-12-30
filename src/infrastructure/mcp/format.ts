import { z } from "zod";
import type { DayStarts, Minutes, StaffAppointment } from "@/application/contracts";
import { weekday } from "@/content/format";
import { isDay } from "@/domain/scheduling/time";

/** Modelo erra conta com minutos. Por aqui a hora entra e sai como se escreve: "14:30". */
export const toTime = (minutes: Minutes) =>
  `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

export const toMinutes = (time: string): Minutes => {
  const [hours = 0, minutes = 0] = time.split(":").map(Number);
  return hours * 60 + minutes;
};

export const day = z.string().refine(isDay, "Use AAAA-MM-DD, com um dia que existe.").describe("Dia, como 2027-03-15");
export const time = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM.")
  .describe("Hora de São Paulo, como 14:30");

/** Só o que é da agenda. Nada do que a pessoa respondeu passa daqui: só se já respondeu. */
export const toVisit = (visit: StaffAppointment) => ({
  id: visit.id,
  patientId: visit.patient.id,
  patientName: visit.patient.name,
  day: visit.day,
  weekday: weekday(visit.day),
  start: toTime(visit.start),
  end: toTime(visit.end),
  kind: visit.kind,
  mode: visit.mode,
  status: visit.status,
  hasSentAnswers: visit.intake === "sent",
  saidComing: visit.saidComing,
});

export const toFreeDay = ({ day, starts }: DayStarts) => ({
  day,
  weekday: weekday(day),
  times: starts.map(toTime),
});
