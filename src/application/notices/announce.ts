import type { AppointmentRecord, Dependencies, Repositories } from "@/application/ports";
import type { Actor } from "@/domain/audit";
import { planNotices } from "@/domain/notices/plan";
import { type AgendaFact, type NoticeKind, PATIENT_NOTICE_KINDS } from "@/domain/notices/types";
import { canAgree } from "@/domain/patient/agreement";
import { slotAt } from "@/domain/scheduling/time";
import type { Slot } from "@/domain/scheduling/types";

export interface AgendaChange {
  type: AgendaFact;
  by: Actor;
  /** Lida depois da mudança, já com a `sequence` nova. */
  appointment: AppointmentRecord;
  /** A hora antiga, ao remarcar. */
  before?: Slot;
}

/** Um fato só gera um aviso de cada tipo: `sequence` sobe a cada mudança da consulta. */
export const noticeKey = (kind: NoticeKind, { id, sequence }: AppointmentRecord) => `${kind}:${id}:${sequence}`;

/**
 * Descarta os avisos que a mudança desmentiu e põe na fila os que ela fez nascer. Chame dentro da transação que
 * mudou a agenda: se ela se desfizer, os avisos se desfazem juntos.
 */
export async function announce(
  { notices, settings, blocks }: Pick<Repositories, "notices" | "settings" | "blocks">,
  { ids, clock }: Pick<Dependencies, "ids" | "clock">,
  { type, by, appointment, before }: AgendaChange,
): Promise<void> {
  const now = clock.now();
  const planned = planNotices({
    fact: type,
    by,
    slot: appointment,
    before,
    now,
    rules: (await settings.read()).rules,
    blocks: await blocks.between(slotAt(now).day, appointment.day),
  });
  // O e-mail anterior só cai se outro o substitui: "amanhã ficou livre" continua verdade depois de outra mudança.
  const replaced = planned.filter(({ kind }) => kind === "near_change").map(({ kind }) => kind);
  // "Veio" não desmente o que ficou combinado: a mensagem que espera a manhã seguinte continua na fila.
  const untrue = PATIENT_NOTICE_KINDS.filter((kind) => kind !== "agreed" || !canAgree(appointment, now));
  await notices.dismissOpen(appointment.id, [...untrue, ...replaced], now);
  await notices.enqueue(
    planned.map(({ kind, dueAt }) => ({
      id: ids.next(),
      key: noticeKey(kind, appointment),
      kind,
      appointmentId: appointment.id,
      dueAt,
    })),
  );
}
