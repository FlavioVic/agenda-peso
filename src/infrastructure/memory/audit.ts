import type { AuditEntry, AuditRepository } from "@/application/ports";
import { newestFirst } from "./order";
import type { MemoryState } from "./state";

/** Não há função que mude ou apague uma linha, e o que sai daqui é cópia. */
export function createAuditRepository(state: MemoryState): AuditRepository {
  const read = (entries: AuditEntry[]) => newestFirst(structuredClone(entries), (entry) => entry.at);

  return {
    async append(entry) {
      if (state.audit.some(({ id }) => id === entry.id)) throw new Error("Esta linha da trilha já existe.");
      state.audit.push(structuredClone(entry));
    },
    ofAppointment: async (appointmentId) =>
      read(state.audit.filter(({ subject }) => subject.type === "appointment" && subject.id === appointmentId)),
    recent: async (limit) =>
      read(state.audit)
        .slice(0, limit)
        .map((entry) => ({
          ...entry,
          device: state.sessions.find(({ id }) => id === entry.sessionId)?.device ?? null,
        })),
  };
}
