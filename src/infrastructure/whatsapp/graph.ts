/** A API da Meta. Cada versão dela dura uns dois anos. */
const GRAPH = "https://graph.facebook.com/v26.0";
export const LANGUAGE = "pt_BR";

/** Só o código. A mensagem da Meta costuma repetir o telefone. */
export class WhatsappError extends Error {
  override readonly name = "WhatsappError";
  constructor(readonly code: string) {
    super(`O WhatsApp não aceitou (${code}).`);
  }
}

interface GraphOptions {
  token: string;
  timeoutMs?: number;
  fetch?: typeof fetch;
}

export async function postGraph(
  path: string,
  body: object,
  { token, timeoutMs = 10_000, fetch: send = fetch }: GraphOptions,
): Promise<void> {
  const response = await send(`${GRAPH}/${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (response.ok) return;
  const answer = (await response.json().catch(() => null)) as { error?: { code?: number } } | null;
  throw new WhatsappError(String(answer?.error?.code ?? `http_${response.status}`));
}
