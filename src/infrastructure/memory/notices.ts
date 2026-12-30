import type { NoticeRepository } from "@/application/ports";
import { PATIENT_NOTICE_KINDS, type NoticeKind } from "@/domain/notices/types";
import type { Instant } from "@/domain/scheduling/types";
import { readAppointment, requireRow } from "./appointments";
import { newestFirst, oldestFirst } from "./order";
import type { MemoryState, NoticeRow } from "./state";

const FOR_PATIENTS: readonly NoticeKind[] = PATIENT_NOTICE_KINDS;

const isOpen = ({ status }: NoticeRow) => status === "pending" || status === "prepared";

const isFree = ({ leasedUntil }: NoticeRow, now: Instant) => leasedUntil === null || leasedUntil <= now;

export function createNoticeRepository(state: MemoryState): NoticeRepository {
  const read = (row: NoticeRow) => {
    const { appointmentId, statusAt: _statusAt, leasedUntil: _leasedUntil, ...notice } = row;
    return { ...notice, appointment: readAppointment(state, requireRow(state.appointments, appointmentId)) };
  };
  const readOrNull = (row: NoticeRow | undefined) => (row ? read(row) : null);
  const byDueDate = oldestFirst((row: NoticeRow) => row.dueAt);

  return {
    async enqueue(notices) {
      for (const notice of notices) {
        requireRow(state.appointments, notice.appointmentId);
        if (state.notices.some((row) => row.key === notice.key)) continue;
        state.notices.push({ ...notice, status: "pending", statusAt: null, attempts: 0, leasedUntil: null });
      }
    },
    find: async (id) => readOrNull(state.notices.find((row) => row.id === id)),
    findOpen: async (appointmentId, kind) =>
      readOrNull(state.notices.find((row) => row.appointmentId === appointmentId && row.kind === kind && isOpen(row))),
    openForPatients: async () =>
      state.notices
        .filter((row) => isOpen(row) && FOR_PATIENTS.includes(row.kind))
        .sort(byDueDate)
        .map(read),
    async setStatus(id, status, at) {
      Object.assign(requireRow(state.notices, id), { status, statusAt: at, leasedUntil: null });
    },
    async dismissOpen(appointmentId, kinds, at) {
      for (const row of state.notices) {
        if (row.appointmentId !== appointmentId || !kinds.includes(row.kind) || !isOpen(row)) continue;
        Object.assign(row, { status: "dismissed", statusAt: at, leasedUntil: null });
      }
    },
    async claim({ kinds, now, leaseUntil, limit }) {
      const wanted: readonly NoticeKind[] = kinds;
      const claimed = state.notices
        .filter((row) => row.status === "pending" && wanted.includes(row.kind) && row.dueAt <= now)
        .filter((row) => isFree(row, now))
        .sort(byDueDate)
        .slice(0, limit);
      for (const row of claimed) {
        row.leasedUntil = leaseUntil;
        row.attempts += 1;
      }
      return claimed.map(read);
    },
    async reserve(ids, { now, leaseUntil }) {
      const reserved = ids.flatMap((id) =>
        state.notices.filter((row) => row.id === id && row.status === "pending" && isFree(row, now)),
      );
      for (const row of reserved) {
        row.leasedUntil = leaseUntil;
        row.attempts += 1;
      }
      return reserved.map(read);
    },
    sentSince: async (at) =>
      newestFirst(
        state.notices.filter(
          ({ status, kind, statusAt }) =>
            status === "sent" && FOR_PATIENTS.includes(kind) && statusAt !== null && statusAt >= at,
        ),
        ({ statusAt }) => statusAt!,
      ).map((row) => ({ ...read(row), sentAt: row.statusAt! })),
    async postpone(id, dueAt) {
      Object.assign(requireRow(state.notices, id), { dueAt, leasedUntil: null });
    },
  };
}
