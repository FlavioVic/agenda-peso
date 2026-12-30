import type { Cipher, Repositories, UnitOfWork } from "@/application/ports";
import { isFailure } from "@/domain/result";
import { createAccessTokenRepository, createAccountRepository, createSessionRepository } from "./access";
import { createAppointmentRepository } from "./appointments";
import { createAuditRepository } from "./audit";
import { createConsentRepository, createDraftRepository, createIntakeRepository } from "./intakes";
import { createNoticeRepository } from "./notices";
import { createMeasurementRepository, createNoteRepository, createPatientRepository } from "./patients";
import { createBlockRepository, createSettingsRepository } from "./practice";
import { emptyState, type MemoryState } from "./state";
import type { TextSlot } from "./text-slot";
import type { TakeTurn } from "./turns";

const createRepositories = (state: MemoryState, cipher: Cipher): Repositories => ({
  appointments: createAppointmentRepository(state),
  blocks: createBlockRepository(state),
  settings: createSettingsRepository(state),
  patients: createPatientRepository(state),
  measurements: createMeasurementRepository(state, cipher),
  notes: createNoteRepository(state, cipher, "notes"),
  agreements: createNoteRepository(state, cipher, "agreements"),
  intakes: createIntakeRepository(state, cipher),
  drafts: createDraftRepository(state, cipher),
  consents: createConsentRepository(state),
  tokens: createAccessTokenRepository(state),
  account: createAccountRepository(state, cipher),
  sessions: createSessionRepository(state),
  notices: createNoticeRepository(state),
  audit: createAuditRepository(state),
});

/**
 * O que vale é o texto guardado. Cada transação abre uma cópia dele e, se der certo, grava a cópia no lugar:
 * desfazer é não gravar, e nenhum objeto devolvido alcança o que está guardado.
 * Todas entram na mesma fila. Por isso `run` dentro de `run` espera por si mesmo e nunca volta.
 */
export function createMemoryUnitOfWork(slot: TextSlot, cipher: Cipher, takeTurn: TakeTurn): UnitOfWork {
  const run: UnitOfWork["run"] = (work) =>
    takeTurn(async () => {
      const saved = slot.read();
      // O que foi guardado por uma versão anterior pode não ter todas as listas.
      const state: MemoryState = { ...emptyState(), ...(saved && JSON.parse(saved)) };
      const result = await work(createRepositories(state, cipher));
      if (!isFailure(result)) {
        const next = JSON.stringify(state);
        if (next !== saved) slot.write(next);
      }
      return result;
    });
  return { run, changeAgenda: run };
}
