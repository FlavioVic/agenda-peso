import { type AgendaChange, announce } from "@/application/notices/announce";
import type { AppointmentRecord, Dependencies, Repositories } from "@/application/ports";
import { isFailure } from "@/domain/result";
import type { AgendaRules, AppointmentStatus, Block, Instant, Slot, VisitKind } from "@/domain/scheduling/types";
import type { Actor } from "@/domain/audit";
import { createMemoryBackend } from "@/infrastructure/memory";
import { keyed, at, rules } from "./sample";

type OfficeDependencies = Pick<Dependencies, "unitOfWork" | "clock" | "ids" | "tokens" | "mailer" | "links">;

const FACTS = { confirmed: "reopened", cancelled: "cancelled", completed: "completed", no_show: "no_show" } as const;

const links: Dependencies["links"] = {
  privateLink: (token) => `https://exemplo.test/c#${token}`,
  bookReturn: "https://exemplo.test/marcar/retorno",
  connector: null,
  staffVisit: (id) => `https://exemplo.test/painel/consultas/${id}`,
  calendar: async () => "",
  intakePdf: async () => "",
};

/** Um consultório que faz o que os casos de uso da agenda fazem: muda a consulta e conta o fato na mesma transação. */
export async function openOffice(now: Instant, changes: { rules?: Partial<AgendaRules>; blocks?: Block[] } = {}) {
  let current = now;
  const { dependencies, sentMail } = createMemoryBackend({ clock: { now: () => current } });
  const deps: OfficeDependencies = { ...dependencies, links };
  const { unitOfWork, ids } = deps;
  let people = 0;

  const read = <T>(work: (repositories: Repositories) => Promise<T>) => unitOfWork.run(work);
  await read(async ({ settings, blocks }) => {
    const { practice } = await settings.read();
    await settings.save({
      rules: { ...rules, ...changes.rules },
      practice: { ...practice, professionalName: "Bernardo Vasconcelos" },
    });
    for (const block of changes.blocks ?? []) await blocks.add(keyed(block));
  });

  const change = async (
    id: string,
    fact: Omit<AgendaChange, "appointment">,
    work: (repositories: Repositories) => Promise<unknown>,
  ): Promise<AppointmentRecord> =>
    unitOfWork.changeAgenda(async (repositories) => {
      if (isFailure(await work(repositories))) throw new Error("A hora do teste já estava tomada.");
      const appointment = (await repositories.appointments.find(id))!;
      await announce(repositories, deps, { ...fact, appointment });
      return appointment;
    });

  return {
    deps,
    sentMail,
    read,
    /** Leva o relógio para este momento. */
    at: (instant: Instant) => void (current = instant),
    book(
      slot: Slot,
      { kind = "first", by = "patient", name = "Caio Menezes" }: { kind?: VisitKind; by?: Actor; name?: string } = {},
    ) {
      const id = ids.next();
      const phone = `119000000${String(++people).padStart(2, "0")}`;
      return change(id, { type: "booked", by }, async ({ appointments, patients }) => {
        const patient = await patients.findOrAdd({
          id: ids.next(),
          name,
          phone,
          key: `${phone} ${name}`,
          createdAt: current,
        });
        const end = slot.start + at(1);
        return appointments.add(
          { id, patientId: patient.id, kind, mode: "in_person", ...slot, end, idempotencyKey: ids.next() },
          { by, at: current },
        );
      });
    },
    move: ({ id, day, start }: AppointmentRecord, to: Slot, by: Actor = "patient") =>
      change(id, { type: "rescheduled", by, before: { day, start } }, ({ appointments }) =>
        appointments.move(id, { ...to, end: to.start + at(1) }, { by, at: current }),
      ),
    setStatus: ({ id }: AppointmentRecord, status: AppointmentStatus, by: Actor = "professional") =>
      change(id, { type: FACTS[status], by }, ({ appointments }) =>
        appointments.setStatus(id, status, { by, at: current }),
      ),
    answer: ({ id }: AppointmentRecord) =>
      read(({ intakes }) =>
        intakes.append({ appointmentId: id, version: 1, answers: {}, consentVersion: "1", submittedAt: current }),
      ),
    /** Avisos ao paciente que ainda não saíram, como "tipo → vencimento". */
    open: async () =>
      Object.fromEntries(
        (await read(({ notices }) => notices.openForPatients())).map(({ kind, dueAt }) => [kind, dueAt]),
      ),
    /** O que o despachante pegaria neste momento, sem pegar. */
    mailDue: () =>
      read(({ notices }) => notices.claim({ kinds: ["near_change"], now: current, leaseUntil: current, limit: 99 })),
  };
}
