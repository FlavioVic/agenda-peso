/**
 * Uma linha por fato, em JSON. Só entra o que está nesta lista: endereço de verdade, corpo, cookie e parâmetro levariam
 * nome, link privado ou resposta para um arquivo que muita gente lê.
 */
export interface LogLine {
  level: "info" | "warn" | "error";
  /** O modelo da rota, "/painel/consultas/[id]", ou o nome da ação. Nunca o endereço pedido. */
  route: string;
  requestId?: string;
  status?: number | string;
  milliseconds?: number;
  /** Nome do erro ou código. Nunca a mensagem. */
  code?: string;
}

export function log({ level, route, requestId, status, milliseconds, code }: LogLine): void {
  const line = { at: new Date().toISOString(), level, requestId, route, status, milliseconds, code };
  console[level](JSON.stringify(line));
}

/** O que dá para dizer de um erro sem repetir o que ele carrega. O código do banco costuma vir na causa. */
export function codeOf(error: unknown): string {
  if (!(error instanceof Error)) return "unknown";
  const code = codeIn(error) ?? codeIn(error.cause);
  return code ? `${error.name}:${code}` : error.name;
}

function codeIn(value: unknown): string | null {
  if (typeof value !== "object" || value === null || !("code" in value)) return null;
  return typeof value.code === "string" ? value.code : null;
}
