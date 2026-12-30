import { describe, expect, it, vi } from "vitest";
import type { SummaryRequest } from "@/application/ports";
import { buildReport } from "@/domain/intake/report";
import { ANSWERS } from "../application/steps";
import { createAssistant } from "@/infrastructure/ai";

const version = { version: 1, answers: ANSWERS, submittedAt: "2027-03-10T12:00:00.000Z" };
const { guardianName: _guardianName, ...report } = buildReport(version, ANSWERS, {
  mode: "online",
  today: "2027-03-10",
});
const request: SummaryRequest = { kind: "first", report };

/** A resposta da API no formato dela, sem rede. */
function answering(output: string, stopReason = "end_turn", status = 200) {
  const fetch = vi.fn(
    async (_url: unknown, _init: RequestInit) =>
      new Response(
        JSON.stringify(
          status === 200
            ? {
                id: "msg_1",
                type: "message",
                role: "assistant",
                model: "claude-opus-5-6",
                content: output ? [{ type: "text", text: output }] : [],
                stop_reason: stopReason,
                usage: { input_tokens: 1, output_tokens: 1 },
              }
            : { type: "error", error: { type: "invalid_request_error", message: output } },
        ),
        { status, headers: { "content-type": "application/json" } },
      ),
  );
  return { fetch, assistant: createAssistant({ ANTHROPIC_API_KEY: "chave" }, { fetch: fetch as never })! };
}
const failureOf = (work: Promise<unknown>) => work.catch((reason: unknown) => reason);

describe("a IA", () => {
  it("sem chave não existe", () => expect(createAssistant({})).toBeNull());

  it("devolve o resumo no formato combinado, e corta lista comprida", async () => {
    const many = ["1", "2", "3", "4", "5", "6"];
    const { assistant, fetch } = answering(JSON.stringify({ overview: "Curto.", points: many, questions: [] }));
    expect(await assistant.summarize(request)).toEqual({
      overview: "Curto.",
      points: ["1", "2", "3", "4"],
      questions: [],
    });
    const sent = JSON.parse(String(fetch.mock.calls[0]![1].body));
    expect(sent.output_config.format.type).toBe("json_schema");
    expect(sent.system).toContain("Não dê diagnóstico");
  });

  it("lê o recado como uma de três intenções", async () => {
    expect(await answering('{"intent":"change"}').assistant.readReply("não vou")).toBe("change");
  });

  it.each([
    ["recusou", "", "refusal", 200, "refusal"],
    ["parou no meio", '{"overview":"a","points":[],"questions":[]}', "max_tokens", 200, "max_tokens"],
    ["inventou outro formato", '{"nada":1}', "end_turn", 200, "unreadable"],
    ["a API recusou", "tomo losartana", "end_turn", 400, "api_400"],
  ])("%s: vira só um código, sem repetir o que o paciente escreveu", async (_, output, stop, status, code) => {
    const error = await failureOf(answering(output, stop, status).assistant.summarize(request));
    expect(error).toMatchObject({ name: "AssistantError", code });
    expect(JSON.stringify(error) + String(error)).not.toContain("losartana");
  });
});
