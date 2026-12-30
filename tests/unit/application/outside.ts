import type { Assistant, Messenger, PatientMessage, SummaryRequest } from "@/application/ports";
import type { ReplyIntent } from "@/domain/notices/types";

export const SUMMARY = {
  overview: "Quer comer melhor.",
  points: ["Dorme pouco e pula o café."],
  questions: ["Como é a noite?"],
};

/** O WhatsApp e a IA de mentira: anotam o que receberam e falham quando se manda. */
export function outside() {
  const state = {
    sent: [] as PatientMessage[],
    replies: [] as { phone: string; text: string }[],
    asked: [] as (SummaryRequest | string)[],
    intent: "coming" as ReplyIntent,
    isDown: false,
    errors: [] as unknown[],
  };
  const check = () => {
    if (state.isDown) throw new Error("fora do ar");
  };
  const messenger: Messenger = {
    isSimulated: false,
    async send(message) {
      check();
      state.sent.push(message);
    },
    async reply(message) {
      check();
      state.replies.push(message);
    },
  };
  const assistant: Assistant = {
    async summarize(request) {
      state.asked.push(request);
      check();
      return SUMMARY;
    },
    async readReply(text) {
      state.asked.push(text);
      check();
      return state.intent;
    },
  };
  return Object.assign(state, { messenger, assistant, onError: (error: unknown) => void state.errors.push(error) });
}
