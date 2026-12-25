import { system } from "@/content/system";

/** O pedido não chegou a ter resposta: rede, defeito ou uso acima do normal. Nada do que estava na tela some. */
export function whatWentWrong(error: unknown, offline: string = system.offline): string {
  if (!navigator.onLine) return offline;
  return error instanceof Error && error.name === "TooManyRequests" ? system.tooManyRequests : system.unexpected;
}
