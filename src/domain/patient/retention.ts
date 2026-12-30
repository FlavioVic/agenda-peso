import { instantOf, slotAt } from "@/domain/scheduling/time";
import type { AppointmentStatus, Day, Instant, Slot } from "@/domain/scheduling/types";

/** O prontuário fica guardado pelo menos isto depois do último registro. */
const YEARS_KEPT = 20;

/** O que pode ser feito com o cadastro de uma pessoa que pede para ser esquecida. */
export type Keeping =
  /** Nunca foi atendida, ou o prazo já passou. */
  | { status: "free" }
  /** Há prontuário, e a norma manda guardar até este dia. */
  | { status: "kept_record"; until: Day }
  /** Uma consulta já passou e ninguém disse se a pessoa veio. */
  | { status: "unresolved_visit" };

export interface KeptRecord {
  visits: readonly (Slot & { status: AppointmentStatus })[];
  /** Quando cada anotação e cada combinado foram gravados. */
  written: readonly Instant[];
  /** Os dias em que houve medida. */
  measured: readonly Day[];
}

/** A mesma conta de `erase_patient`, no banco, que confere de novo na hora de apagar. */
export function keepingOf({ visits, written, measured }: KeptRecord, now: Instant): Keeping {
  const days = [
    ...visits.filter(({ status }) => status === "completed").map(({ day }) => day),
    ...written.map((instant) => slotAt(instant).day),
    ...measured,
  ].sort();
  const last = days.at(-1);
  const until = last && yearsAfter(last, YEARS_KEPT);
  if (until && until >= slotAt(now).day) return { status: "kept_record", until };
  const isUnresolved = visits.some((visit) => visit.status === "confirmed" && instantOf(visit) < now);
  return { status: isUnresolved ? "unresolved_visit" : "free" };
}

const yearsAfter = (day: Day, years: number): Day => `${Number(day.slice(0, 4)) + years}${day.slice(4)}`;
