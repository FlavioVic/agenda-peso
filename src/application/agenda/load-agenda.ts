import type { AppointmentRecord, BlockRepository, Dependencies, Repositories, Settings } from "@/application/ports";
import type { Agenda, Calendar } from "@/domain/scheduling/agenda";
import { nationalHolidays } from "@/domain/scheduling/holidays";
import { addDays, slotAt } from "@/domain/scheduling/time";
import type { Day } from "@/domain/scheduling/types";

type Loader = Pick<Dependencies, "clock" | "ids">;

const yearOf = (day: Day) => Number(day.slice(0, 4));

/** Os feriados de um ano viram bloqueios na primeira vez que alguém olha para ele. */
async function addMissingHolidays(blocks: BlockRepository, { clock, ids }: Loader, from: Day, to: Day) {
  const thisYear = yearOf(slotAt(clock.now()).day);
  // O lembrete também conta os dias de hoje até a consulta. O teto é para um pedido torto, no ano 9000.
  const first = Math.max(Math.min(yearOf(from), thisYear), thisYear - 1);
  const last = Math.min(yearOf(to), thisYear + 2);
  for (let year = first; year <= last; year++) {
    const holidays = nationalHolidays(year).map((holiday) => ({ ...holiday, id: ids.next() }));
    await blocks.addHolidays(year, holidays);
  }
}

export async function loadCalendar(
  repositories: Pick<Repositories, "settings" | "blocks">,
  loader: Loader,
  { from, to }: { from: Day; to: Day },
): Promise<Calendar & Settings> {
  const settings = await repositories.settings.read();
  await addMissingHolidays(repositories.blocks, loader, from, to);
  return { ...settings, blocks: await repositories.blocks.between(from, to) };
}

export async function loadAgenda(
  repositories: Pick<Repositories, "settings" | "blocks" | "appointments">,
  loader: Loader,
  days: { from: Day; to: Day },
): Promise<Agenda<AppointmentRecord> & Settings> {
  const calendar = await loadCalendar(repositories, loader, days);
  return { ...calendar, appointments: await repositories.appointments.between(days.from, days.to) };
}

/** Tudo o que o paciente pode ver: de hoje ao fim da janela aberta. */
export async function loadOpenAgenda(
  repositories: Pick<Repositories, "settings" | "blocks" | "appointments">,
  loader: Loader,
) {
  const today = slotAt(loader.clock.now()).day;
  const { rules } = await repositories.settings.read();
  return loadAgenda(repositories, loader, { from: today, to: addDays(today, rules.horizonDays) });
}
