import { announce } from "@/application/notices/announce";
import type { Change, Repositories } from "@/application/ports";
import { retryAt } from "@/domain/notices/retry";
import { type AgendaFact, PATIENT_NOTICE_KINDS } from "@/domain/notices/types";
import { addMinutes } from "@/domain/scheduling/time";
import type { Instant, Slot } from "@/domain/scheduling/types";
import type { FixtureVisit } from "./clinic";
import { fixtureId } from "./ids";

type Notices = Pick<Repositories, "notices">;

/** Quem cria os avisos é o caso de uso do produto, com o relógio parado na hora do fato. */
export async function announceAt(
  repositories: Repositories,
  { appointment: { id } }: FixtureVisit,
  { type, before, ...change }: Change & { type: AgendaFact; before?: Slot | undefined },
) {
  const appointment = (await repositories.appointments.find(id))!;
  const number = Number(id.slice(-12)) * 100 + appointment.sequence * 10;
  let position = 0;
  const ids = { next: () => fixtureId("notice", number + position++) };
  const clock = { now: () => change.at };
  await announce(repositories, { ids, clock }, { type, by: change.by, appointment, ...(before && { before }) });
}

/** O que ele já tinha resolvido até `until`: mandou quase tudo e dispensou o que combinou em pessoa. */
export async function settleNotices({ notices }: Notices, visit: FixtureVisit, until: Instant) {
  const { id, kind: visitKind } = visit.appointment;
  for (const kind of PATIENT_NOTICE_KINDS) {
    const notice = await notices.findOpen(id, kind);
    if (!notice || notice.dueAt >= until) continue;
    if (kind === "reminder" && visit.leftBehind === "forgotten_reminder") continue;
    const at = addMinutes(notice.dueAt, 25);
    if (kind === "cancelled" && visit.leftBehind === "unsent_message")
      await notices.setStatus(notice.id, "prepared", at);
    else await notices.setStatus(notice.id, kind === "booked" && visitKind === "return" ? "dismissed" : "sent", at);
  }
}

/** O servidor de e-mail ficou fora do ar em todas as tentativas. */
export async function failStaffNotice({ notices }: Notices, dueAt: Instant) {
  for (let now: Instant | null = dueAt; now;) {
    const [notice] = await notices.claim({ kinds: ["near_change"], now, leaseUntil: addMinutes(now, 15), limit: 1 });
    if (!notice) return;
    const again = retryAt(notice.attempts, now);
    if (again) await notices.postpone(notice.id, again);
    else await notices.setStatus(notice.id, "failed", now);
    now = again;
  }
}
