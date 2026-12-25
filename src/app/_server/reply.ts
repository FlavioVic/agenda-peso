import { headers } from "next/headers";
import { AccessDenied } from "@/application/access";
import { InvalidRequest, TooManyRequests } from "@/application/shared/request";
import { isFailure } from "@/domain/result";
import { codeOf, log } from "@/infrastructure/log";
import { REQUEST_ID } from "./device-session";
import type { Refusal, Reply } from "../_client/reply";

/** O que não é defeito nosso: saiu, falta o segundo fator, pediu demais ou mandou coisa torta. Nulo é defeito. */
export function refusalOf(error: unknown): Refusal | null {
  if (error instanceof AccessDenied) return error.reason;
  if (error instanceof TooManyRequests) return "too_many_requests";
  if (error instanceof InvalidRequest) return "invalid_request";
  return null;
}

/**
 * Exceção de Server Action chega ao navegador sem nome, e a tela não saberia o que dizer. As esperadas viajam como
 * valor; o defeito continua exceção, e o Next esconde a mensagem dele.
 */
export async function answer<Value>(action: string, work: () => Promise<Value>): Promise<Reply<Value>> {
  const startedAt = performance.now();
  const requestId = (await headers()).get(REQUEST_ID);
  const record = (level: "info" | "warn" | "error", status: string, code?: string) =>
    log({
      level,
      route: action,
      status,
      milliseconds: Math.round(performance.now() - startedAt),
      ...(requestId && { requestId }),
      ...(code && { code }),
    });
  try {
    const value = await work();
    if (isFailure(value)) record("info", "refused", value.error);
    else record("info", "ok");
    return { value };
  } catch (error) {
    const refusal = refusalOf(error);
    if (!refusal) {
      record("error", "failed", codeOf(error));
      throw error;
    }
    record("warn", refusal);
    return { refusal };
  }
}
