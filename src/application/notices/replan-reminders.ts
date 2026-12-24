import type { Dependencies, Repositories } from "@/application/ports";
import { isWorthReminding, reminderDue } from "@/domain/notices/reminder";
import { slotAt } from "@/domain/scheduling/time";

/** Os lembretes acompanham o expediente, os bloqueios e o prazo do paciente. Chame na transação que os mudou. */
export async function replanReminders(
  { notices, settings, blocks }: Pick<Repositories, "notices" | "settings" | "blocks">,
  { clock }: Pick<Dependencies, "clock">,
): Promise<void> {
  const reminders = (await notices.openForPatients()).filter(({ kind }) => kind === "reminder");
  if (reminders.length === 0) return;

  const days = reminders.flatMap(({ appointment }) => [slotAt(appointment.createdAt).day, appointment.day]).sort();
  const calendar = {
    rules: (await settings.read()).rules,
    blocks: await blocks.between(days[0]!, days.at(-1)!),
  };
  for (const { id, dueAt, appointment } of reminders) {
    const due = reminderDue(calendar, appointment);
    // Sem nenhum dia de atendimento não há data melhor. Fica como está, para o caso de ser engano.
    if (due === null || due === dueAt) continue;
    if (isWorthReminding(due, appointment.createdAt)) await notices.postpone(id, due);
    else await notices.setStatus(id, "dismissed", clock.now());
  }
}
