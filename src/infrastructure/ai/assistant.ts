import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import type { Assistant } from "@/application/ports";
import { REPLY_INTENTS } from "@/domain/notices/types";
import { REPLY_PROMPT, SUMMARY_PROMPT } from "./prompts";

export interface AiEnvironment {
  /** Vazio desliga a IA: nenhum resumo aparece, e recado de paciente vai todo para o consultório. */
  ANTHROPIC_API_KEY?: string | undefined;
}

interface AiOptions {
  timeoutMs?: number;
  /** Troca o `fetch` nos testes. */
  fetch?: typeof fetch;
}

const MODEL = "claude-opus-5-6";
/** Se o modelo recusar um pedido, a própria Anthropic passa para o substituto, na mesma chamada. */
const FALLBACK = { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" } as const;

const summarySchema = z.object({
  overview: z.string(),
  points: z.array(z.string()),
  questions: z.array(z.string()),
});
const intentSchema = z.object({ intent: z.enum(REPLY_INTENTS) });

/** O modelo não devolveu nada que sirva. Só o motivo, nunca o texto: ele pode repetir a resposta do paciente. */
export class AssistantError extends Error {
  override readonly name = "AssistantError";
  constructor(readonly code: string) {
    super(`A IA não respondeu como devia (${code}).`);
  }
}

export function createAssistant(
  { ANTHROPIC_API_KEY }: AiEnvironment,
  { timeoutMs = 90_000, fetch }: AiOptions = {},
): Assistant | null {
  if (!ANTHROPIC_API_KEY) return null;
  const client = new Anthropic({
    apiKey: ANTHROPIC_API_KEY,
    timeout: timeoutMs,
    maxRetries: 1,
    // O registro do SDK pode trazer o corpo do pedido, que aqui é resposta de paciente.
    logLevel: "off",
    ...(fetch && { fetch }),
  });

  async function ask<Output>(
    schema: z.ZodType<Output>,
    { system, content, effort }: { system: string; content: string; effort: "low" | "medium" },
  ): Promise<Output> {
    const response = await client.beta.messages
      .parse({
        model: MODEL,
        max_tokens: 16_000,
        ...FALLBACK,
        betas: [...FALLBACK.betas],
        system,
        messages: [{ role: "user", content }],
        output_config: { effort, format: betaZodOutputFormat(schema) },
      })
      .catch((error: unknown) => {
        // A mensagem do SDK pode citar o que foi mandado ou o que voltou.
        throw new AssistantError(
          error instanceof Anthropic.APIError ? `api_${error.status ?? error.constructor.name}` : "unreadable",
        );
      });
    if (response.stop_reason !== "end_turn") throw new AssistantError(response.stop_reason ?? "unknown");
    if (response.parsed_output === null) throw new AssistantError("empty");
    return response.parsed_output;
  }

  return {
    async summarize({ kind, report }) {
      const { overview, points, questions } = await ask(summarySchema, {
        system: SUMMARY_PROMPT,
        content: JSON.stringify({ visit: kind, ...report }),
        effort: "medium",
      });
      return { overview, points: points.slice(0, 4), questions: questions.slice(0, 4) };
    },
    async readReply(text) {
      return (await ask(intentSchema, { system: REPLY_PROMPT, content: text, effort: "low" })).intent;
    },
  };
}
