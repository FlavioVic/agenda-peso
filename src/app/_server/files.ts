import "server-only";
import { InvalidRequest, TooManyRequests } from "@/application/shared/request";
import { system } from "@/content/system";
import { codeOf, log } from "@/infrastructure/log";

interface FileDetails {
  type: string;
  disposition: "inline" | "attachment";
  /** Só letras, números, ponto e hífen. Nunca o nome do paciente. */
  name: string;
}

export const file = (body: BodyInit, { type, disposition, name }: FileDetails) =>
  new Response(body, {
    headers: {
      "Content-Type": type,
      "Content-Disposition": `${disposition}; filename="${name}"`,
      "Cache-Control": "private, no-store",
    },
  });

export function refuseFile(status: number, words: string, headers: Record<string, string> = {}): Response {
  return new Response(words, {
    status,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "private, no-store", ...headers },
  });
}

/** O que uma exceção esperada vira numa rota de arquivo. Defeito vira 500, sem mostrar a mensagem. */
export function refusalFor(route: string, error: unknown): Response {
  if (error instanceof InvalidRequest) return refuseFile(400, system.notFound.hint);
  if (error instanceof TooManyRequests) {
    const seconds = Math.max(1, Math.ceil((Date.parse(error.retryAt) - Date.now()) / 1000));
    return refuseFile(429, system.tooManyRequests, { "Retry-After": String(seconds) });
  }
  log({ level: "error", route, status: 500, code: codeOf(error) });
  return refuseFile(500, system.unexpected);
}
