import type { z } from "zod";
import { attempt, type Counter } from "@/application/access/limits";
import type { RateLimiter } from "@/application/ports";
import type { Instant } from "@/domain/scheduling/types";

/** Nenhuma tela manda isto: é defeito nosso ou alguém mexendo no pedido. Numa rota HTTP, é 400. */
export class InvalidRequest extends Error {
  override readonly name = "InvalidRequest";
}

/** Uso acima do normal, que não é erro do contrato: "tente daqui a pouco". Numa rota HTTP, é 429. */
export class TooManyRequests extends Error {
  override readonly name = "TooManyRequests";
  constructor(readonly retryAt: Instant) {
    super("Pedidos demais em pouco tempo.");
  }
}

/** Para entrada sem código de erro próprio. A mensagem não leva o valor, que pode ser dado de paciente. */
export function parseRequest<Output>(schema: z.ZodType<Output>, input: unknown): Output {
  const parsed = schema.safeParse(input);
  if (!parsed.success) throw new InvalidRequest("Pedido fora do formato.");
  return parsed.data;
}

/** Devolve como desfazer a conta, para quando só o erro deve ocupar lugar. */
export async function limitRequests(limiter: RateLimiter, counter: Counter) {
  const decision = await attempt(limiter, [counter]);
  if (!decision.allowed) throw new TooManyRequests(decision.retryAt);
  return decision.giveBack;
}
