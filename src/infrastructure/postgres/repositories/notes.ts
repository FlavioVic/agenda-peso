import { and, desc, eq } from "drizzle-orm";
import type { Note, NoteRepository } from "@/application/ports";
import { fail, ok } from "@/domain/result";
import { appointments, notes } from "../schema";
import { openText, sealedAt, sealText } from "../sealing";
import type { Scope } from "./scope";

export function createNoteRepository({ tx, professionalId, cipher }: Scope): NoteRepository {
  const isMine = eq(notes.professionalId, professionalId);

  const open = async (row: typeof notes.$inferSelect): Promise<Note> => ({
    appointmentId: row.appointmentId,
    text: await openText(cipher, row, sealedAt.note(row.appointmentId, row.revision)),
    revision: row.revision,
    savedAt: row.savedAt,
  });

  return {
    async find(appointmentId) {
      const [row] = await tx
        .select()
        .from(notes)
        .where(and(isMine, eq(notes.appointmentId, appointmentId)));
      return row ? open(row) : null;
    },

    async save({ appointmentId, text, revision, savedAt }) {
      const row = {
        revision,
        savedAt,
        ...(await sealText(cipher, text, sealedAt.note(appointmentId, revision))),
      };
      // Quem está atrás não encontra a revisão que esperava e não grava nada, mesmo se os dois chegarem juntos.
      const saved =
        revision === 1
          ? await tx
              .insert(notes)
              .values({ appointmentId, professionalId, ...row })
              .onConflictDoNothing()
              .returning({ revision: notes.revision })
          : await tx
              .update(notes)
              .set(row)
              .where(and(isMine, eq(notes.appointmentId, appointmentId), eq(notes.revision, revision - 1)))
              .returning({ revision: notes.revision });
      return saved.length > 0 ? ok(null) : fail("conflict");
    },

    async ofPatient(patientId) {
      const rows = await tx
        .select({ note: notes })
        .from(notes)
        .innerJoin(appointments, eq(appointments.id, notes.appointmentId))
        .where(and(isMine, eq(appointments.patientId, patientId)))
        .orderBy(desc(appointments.day), desc(appointments.startMinute));
      return Promise.all(rows.map(({ note }) => open(note)));
    },
  };
}
