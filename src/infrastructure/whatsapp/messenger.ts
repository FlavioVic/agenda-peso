import type { Messenger } from "@/application/ports";
import { automaticMessages } from "@/content/notices";
import { spokenSlot } from "@/content/format";
import { LANGUAGE, postGraph } from "./graph";
import { templateName } from "./templates";

export interface WhatsappSettings {
  token: string;
  phoneNumberId: string;
  /** Assina o que a Meta nos manda. */
  appSecret: string;
  /** Escolhido por nós e digitado no painel da Meta ao ligar o webhook. */
  verifyToken: string;
}

const NAMES = {
  token: "WHATSAPP_TOKEN",
  phoneNumberId: "WHATSAPP_PHONE_NUMBER_ID",
  appSecret: "WHATSAPP_APP_SECRET",
  verifyToken: "WHATSAPP_VERIFY_TOKEN",
} as const satisfies Record<keyof WhatsappSettings, string>;

/** Nulo quando nenhuma das quatro existe. Pela metade é engano, e o servidor não sobe. */
export function readWhatsapp(env: Record<string, string | undefined>): WhatsappSettings | null {
  const missing = Object.values(NAMES).filter((name) => !env[name]);
  if (missing.length === Object.keys(NAMES).length) return null;
  if (missing.length > 0) throw new Error(`O WhatsApp automático precisa também de ${missing.join(", ")}.`);
  const read = (field: keyof WhatsappSettings) => env[NAMES[field]] ?? "";
  return {
    token: read("token"),
    phoneNumberId: read("phoneNumberId"),
    appSecret: read("appSecret"),
    verifyToken: read("verifyToken"),
  };
}

/** A API oficial, chamada Cloud API. */
export function createMessenger(
  { token, phoneNumberId }: Pick<WhatsappSettings, "token" | "phoneNumberId">,
  options: { timeoutMs?: number; fetch?: typeof fetch } = {},
): Messenger {
  const post = (phone: string, content: object) =>
    postGraph(
      `${phoneNumberId}/messages`,
      { messaging_product: "whatsapp", recipient_type: "individual", to: `55${phone}`, ...content },
      { token, ...options },
    );
  return {
    isSimulated: false,
    send({ noticeId, appointmentId, kind, phone, patientFirstName, professionalName, link, ...slot }) {
      const values = { nome: patientFirstName, profissional: professionalName, quando: spokenSlot(slot), link };
      const buttons = Object.keys(automaticMessages[kind].buttons ?? {});
      return post(phone, {
        type: "template",
        // Volta no aviso de que a mensagem não chegou.
        biz_opaque_callback_data: noticeId,
        template: {
          name: templateName(kind),
          language: { code: LANGUAGE },
          components: [
            {
              type: "body",
              parameters: Object.entries(values).map(([parameter_name, text]) => ({
                type: "text",
                parameter_name,
                text,
              })),
            },
            ...buttons.map((intent, index) => ({
              type: "button",
              sub_type: "quick_reply",
              index: String(index),
              parameters: [{ type: "payload", payload: `${intent}:${appointmentId}` }],
            })),
          ],
        },
      });
    },
    reply: ({ phone, text }) => post(phone, { type: "text", text: { body: text, preview_url: false } }),
  };
}

/** Vitrine. O visitante digita o número que quiser, e a pessoa do outro lado não pediu nada. */
export const simulatedMessenger: Messenger = {
  isSimulated: true,
  send: async () => {},
  reply: async () => {},
};
