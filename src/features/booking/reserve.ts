import type {
  BookingInput,
  PatientAppointment,
  PatientError,
  PatientGateway,
  Result,
  Slot,
} from "@/application/contracts";

type Order = Omit<BookingInput, "idempotencyKey">;
type Answer = Result<PatientAppointment, PatientError<"book">>;

const samePerson = (one: Order, other: Order) => one.name === other.name && one.phone === other.phone;
const sameSlot = (one: Slot, other: Slot) => one.day === other.day && one.start === other.start;

/**
 * Marca uma vez só, mesmo quando a resposta se perde no caminho. A chave repetida traz de volta a consulta que já
 * existia, que pode não ser a que a pessoa quer agora: nesse meio tempo ela trocou a hora, o tipo ou o número. O que
 * sai daqui é sempre a última escolha, com uma consulta só na agenda.
 */
export function createReservation(gateway: PatientGateway, newKey: () => string) {
  /** Pedido sem resposta: pode ou não ter virado consulta. */
  let pending: { order: Order; key: string } | null = null;

  const undo = async () => {
    const undone = await gateway.cancel();
    if (undone.ok || undone.error === "not_found") pending = null;
    return pending === null;
  };

  /** O que veio é de um pedido antigo. Acerta com o de agora. */
  async function settle(found: PatientAppointment, order: Order, isSamePerson: boolean): Promise<Answer> {
    const { day, start, kind, mode } = order;
    if (isSamePerson && found.kind === kind && found.mode === mode) {
      if (sameSlot(found, order)) return { ok: true, value: found };
      const moved = await gateway.reschedule({ day, start });
      if (moved.ok) return moved;
      if (moved.error === "slot_taken") return { ok: false, error: "slot_taken" };
      // Em cima da hora por aqui não muda mais: a pessoa vê a consulta que existe, com o caminho para o consultório.
      if (moved.error === "too_late") return { ok: true, value: found };
      pending = null;
      return reserve(order);
    }
    return (await undo()) ? reserve(order) : { ok: true, value: found };
  }

  async function reserve(order: Order): Promise<Answer> {
    const { order: lost, key } = (pending ??= { order, key: newKey() });
    const isSamePerson = samePerson(lost, order);
    let answer = await gateway.book({ ...order, idempotencyKey: key });
    // A chave é de uma consulta em outro nome: só quem escreve aquele nome de novo chega nela.
    const isFromOther = !answer.ok && answer.error === "invalid_visit" && !isSamePerson;
    if (isFromOther) answer = await gateway.book({ ...lost, idempotencyKey: key });
    if (!answer.ok) {
      pending = null;
      return answer;
    }
    const settled = await settle(answer.value, order, isSamePerson || !isFromOther);
    if (settled.ok) pending = null;
    return settled;
  }

  return reserve;
}
