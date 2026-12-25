import { appointment } from "@/content/appointment";
import { system } from "@/content/system";

/** O pedido não chegou a ter resposta. Fica tudo como estava, e o mesmo toque tenta de novo. */
export function whatWentWrong(error: unknown): string {
  if (!navigator.onLine) return appointment.offline;
  return error instanceof Error && error.name === "TooManyRequests" ? system.tooManyRequests : system.unexpected;
}
