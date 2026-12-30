import { and, desc, eq } from "drizzle-orm";
import type { Note, NoteRepository } from "@/application/ports";
import { fail, ok } from "@/domain/result";
import { agreements, appointments, notes } from "../schema";
import { openText, sealedAt, sealText } from "../sealing";
import type { Scope } from "./scope";

export const createNoteRepository = (scope: Scope) => createTextRepository(scope, notes, sealedAt.note);
export const createAgreementRepository = (scope: Scope) => createTextRepository(scope, agreements, sealedAt.agreement);

function createTextRepository(
  { tx, professionalId, cipher }: Scope,
  table: typeof notes | typeof agreements,
  contextOf: typeof sealedAt.note,
): NoteRepository {
  const isMine = eq(table.professionalId, professionalId);

  const open = async (row: typeof notes.$inferSelect): Promise<Note> => ({
    appointmentId: row.appointmentId,
    text: await openText(cipher, row, contextOf(row.appointmentId, row.revision)),
    revision: row.revision,
    savedAt: row.savedAt,
  });

  return {
    async find(appointmentId) {
      const [row] = await tx
        .select()
        .from(table)
        .where(and(isMine, eq(table.appointmentId, appointmentId)));
      return row ? open(row) : null;
    },

    async save({ appointmentId, text, revision, savedAt }) {
      const row = {
        revision,
        savedAt,
        ...(await sealText(cipher, text, contextOf(appointmentId, revision))),
      };
      // Quem está atrás não encontra a revisão que esperava e não grava nada, mesmo se os dois chegarem juntos.
      const saved =
        revision === 1
          ? await tx
              .insert(table)
              .values({ appointmentId, professionalId, ...row })
              .onConflictDoNothing()
              .returning({ revision: table.revision })
          : await tx
              .update(table)
              .set(row)
              .where(and(isMine, eq(table.appointmentId, appointmentId), eq(table.revision, revision - 1)))
              .returning({ revision: table.revision });
      return saved.length > 0 ? ok(null) : fail("conflict");
    },

    async ofPatient(patientId) {
      const rows = await tx
        .select({ note: table })
        .from(table)
        .innerJoin(appointments, eq(appointments.id, table.appointmentId))
        .where(and(isMine, eq(appointments.patientId, patientId)))
        .orderBy(desc(appointments.day), desc(appointments.startMinute));
      return Promise.all(rows.map(({ note }) => open(note)));
    },
  };
}
