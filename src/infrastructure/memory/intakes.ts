import type {
  Cipher,
  ConsentRepository,
  Draft,
  DraftRepository,
  IntakeRepository,
  IntakeVersion,
  StoredSummary,
} from "@/application/ports";
import { fail, ok } from "@/domain/result";
import { isConfirmed, requireRow } from "./appointments";
import { bySlot, newestFirst } from "./order";
import { openRow, sealRow } from "./sealed-rows";
import type { MemoryState, SealedRow } from "./state";

const intakeContext = ({ appointmentId, version }: Pick<IntakeVersion, "appointmentId" | "version">) => ({
  table: "intake_versions",
  id: appointmentId,
  version,
});

const summaryContext = ({ appointmentId, version }: Pick<StoredSummary, "appointmentId" | "version">) => ({
  table: "intake_summaries",
  id: appointmentId,
  version,
});

export function createIntakeRepository(state: MemoryState, cipher: Cipher): IntakeRepository {
  const openNewestFirst = (rows: SealedRow<IntakeVersion, "answers">[]) =>
    Promise.all(
      newestFirst(rows, (row) => row.submittedAt).map((row) =>
        openRow<IntakeVersion, "answers">(cipher, row, intakeContext(row)),
      ),
    );

  const findSummary = ({ appointmentId, version }: Pick<StoredSummary, "appointmentId" | "version">) =>
    state.summaries.find((row) => row.appointmentId === appointmentId && row.version === version);

  return {
    async append(intake) {
      requireRow(state.appointments, intake.appointmentId);
      // Cifra antes de conferir: entre conferir e gravar não pode haver espera.
      const row = await sealRow(cipher, intake, ["answers"], intakeContext(intake));
      const exists = state.intakes.some(
        ({ appointmentId, version }) => appointmentId === intake.appointmentId && version === intake.version,
      );
      if (exists) return fail("conflict");
      state.intakes.push(row);
      return ok(null);
    },
    ofAppointment: (appointmentId) =>
      openNewestFirst(state.intakes.filter((row) => row.appointmentId === appointmentId)),
    ofPatient: (patientId) =>
      openNewestFirst(
        state.intakes.filter((row) => requireRow(state.appointments, row.appointmentId).patientId === patientId),
      ),
    correctedSince: async (at) =>
      newestFirst(
        state.intakes.filter((row) => row.version > 1 && row.submittedAt >= at),
        (row) => row.submittedAt,
      ).map(({ appointmentId, version, submittedAt }) => ({ appointmentId, version, submittedAt })),
    async addSummary(summary) {
      const row = await sealRow(cipher, summary, ["summary"], summaryContext(summary));
      if (!findSummary(summary)) state.summaries.push(row);
    },
    async summaryOf(appointmentId, version) {
      const row = findSummary({ appointmentId, version });
      return row ? openRow<StoredSummary, "summary">(cipher, row, summaryContext(row)) : null;
    },
    withoutSummary: async ({ from, consentedSince }) =>
      state.appointments
        .filter((row) => isConfirmed(row) && row.day >= from)
        .sort(bySlot)
        .flatMap(({ id }) => {
          const versions = state.intakes.filter(({ appointmentId }) => appointmentId === id);
          const latest = versions.find((row) => versions.every(({ version }) => version <= row.version));
          if (!latest || latest.consentVersion < consentedSince || findSummary(latest)) return [];
          return [{ appointmentId: id, version: latest.version }];
        }),
  };
}

const draftContext = ({ appointmentId, revision }: Pick<Draft, "appointmentId" | "revision">) => ({
  table: "intake_drafts",
  id: appointmentId,
  version: revision,
});

export const createDraftRepository = (state: MemoryState, cipher: Cipher): DraftRepository => ({
  async find(appointmentId) {
    const row = state.drafts.find((draft) => draft.appointmentId === appointmentId);
    return row ? openRow<Draft, "answers">(cipher, row, draftContext(row)) : null;
  },
  async save(draft) {
    requireRow(state.appointments, draft.appointmentId);
    const row = await sealRow(cipher, draft, ["answers"], draftContext(draft));
    const stored = state.drafts.find(({ appointmentId }) => appointmentId === draft.appointmentId);
    if ((stored?.revision ?? 0) !== draft.revision - 1) return fail("conflict");
    if (stored) Object.assign(stored, row);
    else state.drafts.push(row);
    return ok(null);
  },
  async remove(appointmentId) {
    state.drafts = state.drafts.filter((draft) => draft.appointmentId !== appointmentId);
  },
});

export const createConsentRepository = (state: MemoryState): ConsentRepository => ({
  async add(consent) {
    requireRow(state.appointments, consent.appointmentId);
    const accepted = state.consents.some(
      (row) => row.appointmentId === consent.appointmentId && row.version === consent.version,
    );
    // Vale a data do primeiro sim.
    if (!accepted) state.consents.push({ ...consent });
  },
  async latest(appointmentId) {
    const [latest] = newestFirst(
      state.consents.filter((row) => row.appointmentId === appointmentId),
      (row) => row.acceptedAt,
    );
    return latest ? { ...latest } : null;
  },
});
