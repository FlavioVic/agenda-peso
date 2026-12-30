import type { AuditEntry, Dependencies, Repositories, StaffSessionRecord } from "@/application/ports";
import { CONSENT_VERSION, consentText } from "@/content/consent";
import type { AgendaFact } from "@/domain/notices/types";
import { openingOn } from "@/domain/scheduling/openings";
import { addDays, addMinutes, instantOf, slotAt } from "@/domain/scheduling/time";
import type { AppointmentStatus, Day } from "@/domain/scheduling/types";
import type { Clinic, FixtureVisit } from "./clinic";
import { DEMO_ACCESS } from "./demo-access";
import { fixtureId } from "./ids";
import { announceAt, failStaffNotice, settleNotices } from "./notices";

type Tools = Pick<Dependencies, "tokens" | "passwords">;

const LINK_LASTS = 168 * 60;
/** Aviso resolvido há mais tempo que isso já teria sido apagado pela rotina de limpeza. */
const DAYS_OF_NOTICES = 60;
const FACTS: Record<AppointmentStatus, AgendaFact> = {
  confirmed: "reopened",
  cancelled: "cancelled",
  completed: "completed",
  no_show: "no_show",
};

/**
 * Grava o consultório pelas portas, numa transação só: serve à memória e ao Postgres, e o que ele viola numa regra
 * de verdade não entra. `false` quando já estava plantado.
 */
export async function plantClinic(
  { unitOfWork, ...tools }: Tools & Pick<Dependencies, "unitOfWork">,
  clinic: Clinic,
): Promise<boolean> {
  const passwordHash = await tools.passwords.hash(DEMO_ACCESS.staff.password);
  return unitOfWork.changeAgenda(async (repositories) => {
    if (await repositories.patients.find(clinic.patients[0]!.id)) return false;
    await repositories.settings.save(clinic.settings);
    await repositories.account.update({ passwordHash });
    for (const { year, blocks } of clinic.holidays) await repositories.blocks.addHolidays(year, blocks);
    for (const block of clinic.blocks) await repositories.blocks.add({ ...block, idempotencyKey: block.id });
    for (const patient of clinic.patients) await repositories.patients.findOrAdd(patient);
    for (const visit of clinic.visits) await plantVisit(repositories, tools, clinic, visit);
    await repositories.measurements.add(clinic.measurements, fixtureId("attempt", 1));
    await plantTrail(repositories, tools, clinic);
    return true;
  });
}

async function plantVisit(repositories: Repositories, tools: Tools, clinic: Clinic, visit: FixtureVisit) {
  const { appointments, notes, agreements } = repositories;
  const { appointment, booked } = visit;
  const { id } = appointment;
  const today = slotAt(clinic.now).day;
  const hasNotices = appointment.day >= addDays(today, -DAYS_OF_NOTICES);

  const added = await appointments.add(appointment, booked);
  if (!added.ok) throw new Error(`A consulta ${id} caiu em cima de outra.`);
  if (hasNotices) await announceAt(repositories, visit, { ...booked, type: "booked" });
  await plantIntake(repositories, tools, clinic, visit);
  if (visit.person === DEMO_ACCESS.patient.person) await plantDemoLink(repositories, tools, visit);

  for (const event of visit.events) {
    const change = { by: event.by, at: event.at };
    if (hasNotices) await settleNotices(repositories, visit, event.at);
    if (event.type === "moved") await appointments.move(id, event.to, change);
    else await appointments.setStatus(id, event.status, change);
    if (!hasNotices) continue;
    const type = event.type === "moved" ? "rescheduled" : FACTS[event.status];
    await announceAt(repositories, visit, { ...change, type, before: appointment });
    await failStaffNotice(repositories, event.at);
  }
  if (hasNotices) await settleNotices(repositories, visit, instantOf({ day: today, start: 0 }));
  if (visit.note) await notes.save({ appointmentId: id, revision: 1, ...visit.note });
  if (visit.agreement) await agreements.save({ appointmentId: id, revision: 1, ...visit.agreement });
}

async function plantIntake(
  { consents, intakes, drafts }: Repositories,
  { tokens }: Tools,
  { settings }: Clinic,
  { appointment: { id, mode }, intakes: versions, draft }: FixtureVisit,
) {
  const startedAt = versions[0]?.submittedAt ?? draft?.savedAt;
  if (!startedAt) return;
  const { professionalName, professionalCrn, privacyContact, city } = settings.practice;
  await consents.add({
    appointmentId: id,
    version: CONSENT_VERSION,
    textHash: await tokens.hash(consentText({ professionalName, professionalCrn, privacyContact, city })),
    mode,
    acceptedAt: addMinutes(startedAt, -6),
  });
  for (const version of versions) await intakes.append({ ...version, consentVersion: CONSENT_VERSION });
  if (draft) await drafts.save(draft);
}

async function plantDemoLink(
  { tokens }: Repositories,
  tools: Tools,
  { appointment: { id, day, end }, booked }: FixtureVisit,
) {
  await tokens.add({
    hash: await tools.tokens.hash(DEMO_ACCESS.patient.token),
    appointmentId: id,
    use: "link",
    linkHash: null,
    createdBy: "booking",
    createdAt: booked.at,
    expiresAt: addMinutes(instantOf({ day, start: end }), LINK_LASTS),
  });
}

/** A última semana de uso do painel: quem entrou, de que aparelho e o que leu. */
async function plantTrail({ sessions, audit }: Repositories, { tokens }: Tools, clinic: Clinic) {
  const entries: Omit<AuditEntry, "id" | "requestId">[] = [];
  const calendar = { rules: clinic.settings.rules, blocks: clinic.blocks };

  for (const [index, day] of clinic.recentWorkdays.entries()) {
    const startedAt = addMinutes(instantOf({ day, start: openingOn(calendar, day)! }), -12 - index);
    const session: StaffSessionRecord = {
      id: fixtureId("session", index + 1),
      hash: await tokens.hash(`${fixtureId("session", index + 1)} ${day}`),
      use: "panel",
      device: index % 2 === 0 ? "Chrome no Windows" : "Safari no iPhone",
      startedAt,
      expiresAt: addMinutes(startedAt, 12 * 60),
      idleUntil: null,
    };
    await sessions.add(session);
    await sessions.end(session.id, addMinutes(startedAt, 9 * 60 + index));

    const line = { actor: "professional", intakeVersion: null, outcome: "ok", sessionId: session.id } as const;
    entries.push({ ...line, at: startedAt, action: "signed_in", subject: { type: "account", id: null } });
    for (const { visit, minutes } of readingsOf(clinic, day)) {
      const subject = { type: "appointment", id: visit.appointment.id } as const;
      entries.push({ ...line, at: addMinutes(startedAt, minutes), action: "intake_read", subject, intakeVersion: 1 });
    }
  }
  const forgotten = clinic.recentWorkdays.at(-2)!;
  entries.push({
    at: instantOf({ day: forgotten, start: 21 * 60 + 14 }),
    actor: "professional",
    action: "signed_in",
    subject: { type: "account", id: null },
    intakeVersion: null,
    outcome: "denied",
    sessionId: null,
  });

  entries.sort((a, b) => (a.at < b.at ? -1 : 1));
  for (const [index, entry] of entries.entries()) {
    await audit.append({ id: fixtureId("audit", index + 1), requestId: `fixture-${index + 1}`, ...entry });
  }
}

/** No começo do dia ele lê as anamneses do dia. No último, adianta as que vêm: por isso uma correção vira novidade. */
function readingsOf({ visits, now, recentWorkdays }: Clinic, day: Day) {
  const isLast = day === recentWorkdays[0];
  return visits
    .filter(
      ({ intakes: [first], appointment }) => first && (appointment.day === day || (isLast && appointment.day > day)),
    )
    .filter(
      ({ intakes }) => intakes[0]!.submittedAt < instantOf({ day, start: 0 }) && now > instantOf({ day, start: 0 }),
    )
    .map((visit, index) => ({ visit, minutes: 4 + index * 3 }));
}
