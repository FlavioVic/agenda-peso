import { randomInt, randomUUID } from "node:crypto";
import { announce } from "@/application/notices";
import type { UnitOfWork } from "@/application/ports";
import { addDays, slotAt } from "@/domain/scheduling/time";
import type { Instant, Minutes } from "@/domain/scheduling/types";

interface Booking {
  unitOfWork: UnitOfWork;
  now: Instant;
  start: Minutes;
  name?: string;
}

/** Marca para amanhã pelo link, como o paciente: cinco minutos de consulta, e os avisos na mesma transação. */
export const bookTomorrow = ({ unitOfWork, now, start, name = "Caio Menezes" }: Booking) =>
  unitOfWork.changeAgenda(async (repositories) => {
    const phone = `119${String(randomInt(1e8)).padStart(8, "0")}`;
    const key = `${phone} ${name}`;
    const patient = await repositories.patients.findOrAdd({ id: randomUUID(), name, phone, key, createdAt: now });
    const id = randomUUID();
    const slot = { day: addDays(slotAt(now).day, 1), start, end: start + 5 };
    const added = await repositories.appointments.add(
      { id, patientId: patient.id, kind: "first", mode: "online", ...slot, idempotencyKey: randomUUID() },
      { by: "patient", at: now },
    );
    if (!added.ok) throw new Error(added.error);
    const appointment = (await repositories.appointments.find(id))!;
    const deps = { clock: { now: () => now }, ids: { next: randomUUID } };
    await announce(repositories, deps, { type: "booked", by: "patient", appointment });
    return appointment;
  });
