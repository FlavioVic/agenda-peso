import type { NewsItem, StaffAppointment } from "@/application/contracts";
import type { AppointmentRecord, Dependencies, Repositories } from "@/application/ports";
import { lastOpening } from "@/domain/scheduling/openings";
import { addDays, DAY_MINUTES, instantOf, slotAt } from "@/domain/scheduling/time";
import type { Instant } from "@/domain/scheduling/types";
import { loadCalendar } from "./load-agenda";

const MAX_NEWS = 5;
/** Quem volta de férias mais longas que isto lê a agenda, e não uma lista. */
const DAYS_BACK = 90;

type ToStaff = (appointment: AppointmentRecord) => StaffAppointment;

/** O que o paciente mudou desde que o último dia de atendimento abriu. O que o próprio consultório fez não é novidade. */
export async function readNews(
  repositories: Repositories,
  deps: Pick<Dependencies, "clock" | "ids">,
  toStaff: ToStaff,
): Promise<NewsItem[]> {
  const since = await newsStart(repositories, deps);
  const items = [
    ...(await agendaNews(repositories, since, toStaff)),
    ...(await corrections(repositories, since, toStaff)),
  ];
  return items.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0)).slice(0, MAX_NEWS);
}

async function newsStart(repositories: Repositories, deps: Pick<Dependencies, "clock" | "ids">): Promise<Instant> {
  const today = slotAt(deps.clock.now()).day;
  const yesterday = addDays(today, -1);
  const calendar = await loadCalendar(repositories, deps, { from: addDays(today, -DAYS_BACK), to: today });
  return instantOf(lastOpening(calendar, { day: yesterday, start: DAY_MINUTES }) ?? { day: yesterday, start: 0 });
}

/**
 * De cada consulta, só a última mudança: quem marcou e desistiu no mesmo dia é uma desistência. Se a última foi do
 * consultório, ele já sabe, e a frase sobre a pessoa sairia com a hora que ela não escolheu.
 */
async function agendaNews({ appointments }: Repositories, since: Instant, toStaff: ToStaff): Promise<NewsItem[]> {
  const seen = new Set<string>();
  const items: NewsItem[] = [];
  for (const { id, at, by, type, appointment } of await appointments.changesSince(since)) {
    if (seen.has(appointment.id)) continue;
    seen.add(appointment.id);
    if (by !== "patient" || (type !== "booked" && type !== "rescheduled" && type !== "cancelled")) continue;
    items.push({ id, at, change: type, appointment: toStaff(appointment) });
  }
  return items;
}

/** Só interessa a quem já tinha lido: para os outros, a versão corrigida é a primeira que vão ver. */
async function corrections(
  { intakes, audit, appointments }: Repositories,
  since: Instant,
  toStaff: ToStaff,
): Promise<NewsItem[]> {
  const items: NewsItem[] = [];
  const seen = new Set<string>();
  for (const { appointmentId, version, submittedAt } of await intakes.correctedSince(since)) {
    if (seen.has(appointmentId)) continue;
    seen.add(appointmentId);
    const wasRead = (await audit.ofAppointment(appointmentId)).some(
      ({ actor, outcome, intakeVersion, at }) =>
        actor === "professional" && outcome === "ok" && intakeVersion !== null && at < submittedAt,
    );
    const appointment = wasRead ? await appointments.find(appointmentId) : null;
    if (!appointment) continue;
    const id = `${appointmentId}:${version}`;
    items.push({ id, at: submittedAt, change: "intake_corrected", appointment: toStaff(appointment) });
  }
  return items;
}
