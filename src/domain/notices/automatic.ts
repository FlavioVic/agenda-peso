import { slotAt } from "../scheduling/time";
import type { Instant } from "../scheduling/types";
import { isDaytime } from "./daytime";
import { arrangeQueue, isDue, type OpenNotice } from "./queue";
import { MAX_ATTEMPTS } from "./retry";
import type { NoticeStatus } from "./types";

export interface WaitingNotice extends OpenNotice {
  status: NoticeStatus;
  attempts: number;
}

/**
 * O que pode sair sozinho agora, na ordem da fila e com uma mensagem por consulta. Entre 20h e 8h, nada.
 *
 * Vale tudo o que é de hoje, e não só o que já venceu: na hospedagem gratuita o despertador toca uma vez por dia.
 */
export function readyToSend<Notice extends WaitingNotice>(notices: Notice[], now: Instant) {
  const { day: today, start } = slotAt(now);
  if (!isDaytime(start)) return [];
  const isTime = ({ kind, dueAt, attempts }: Notice) => {
    // Falta marcada por engano se desfaz no mesmo dia, e mensagem mandada não volta.
    if (kind === "missed") return slotAt(dueAt).day < today;
    // Já falhou uma vez: `dueAt` é a hora de tentar de novo.
    return attempts === 0 || dueAt <= now;
  };
  return arrangeQueue(notices, now).filter(
    // `prepared` é a que alguém abriu no WhatsApp: pode já ter ido.
    (notice) => isDue(notice) && notice.status === "pending" && notice.attempts < MAX_ATTEMPTS && isTime(notice),
  );
}
