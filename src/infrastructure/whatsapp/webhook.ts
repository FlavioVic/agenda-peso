import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import type { PatientReply } from "@/application/ports";
import { REPLY_INTENTS } from "@/domain/notices/types";
import { parseWhatsappPhone } from "@/domain/patient/phone";

/** A Meta assina o corpo inteiro, byte por byte. Confira antes de ler. */
export function isFromWhatsapp(body: string, signature: string | null, appSecret: string): boolean {
  const expected = Buffer.from(`sha256=${createHmac("sha256", appSecret).update(body).digest("hex")}`);
  const given = Buffer.from(signature ?? "");
  return given.length === expected.length && timingSafeEqual(given, expected);
}

const messageSchema = z.object({
  id: z.string(),
  /** Falta quando a pessoa esconde o número. Só acontece com quem não recebeu nada nosso nos últimos 30 dias. */
  from: z.string().optional(),
  type: z.string(),
  text: z.object({ body: z.string() }).optional(),
  button: z.object({ payload: z.string().optional(), text: z.string().optional() }).optional(),
});
const statusSchema = z.object({ status: z.string(), biz_opaque_callback_data: z.string().optional() });
const webhookSchema = z.object({
  entry: z.array(
    z.object({
      changes: z.array(
        z.object({
          value: z.object({
            metadata: z.object({ phone_number_id: z.string() }).optional(),
            messages: z.array(z.unknown()).optional(),
            statuses: z.array(z.unknown()).optional(),
          }),
        }),
      ),
    }),
  ),
});

export interface WebhookNews {
  replies: PatientReply[];
  /** Ids de avisos que o WhatsApp aceitou e não entregou. */
  undelivered: string[];
}

const payloadSchema = z.tuple([z.enum(REPLY_INTENTS), z.uuid()]);

/** O que não tem a forma esperada é pulado: a Meta manda muita coisa que não nos diz respeito. */
export function readWebhook(body: string, phoneNumberId: string): WebhookNews {
  const news: WebhookNews = { replies: [], undelivered: [] };
  const parsed = webhookSchema.safeParse(parseJson(body));
  if (!parsed.success) return news;
  for (const { value } of parsed.data.entry.flatMap(({ changes }) => changes)) {
    // Um aplicativo pode cuidar de vários números, e o recado para outro não é nosso.
    if (value.metadata?.phone_number_id !== phoneNumberId) continue;
    for (const item of value.messages ?? []) {
      const reply = toReply(messageSchema.safeParse(item).data);
      if (reply) news.replies.push(reply);
    }
    for (const item of value.statuses ?? []) {
      const status = statusSchema.safeParse(item).data;
      const noticeId = z.uuid().safeParse(status?.biz_opaque_callback_data).data;
      if (status?.status === "failed" && noticeId) news.undelivered.push(noticeId);
    }
  }
  return news;
}

function toReply(message: z.infer<typeof messageSchema> | undefined): PatientReply | null {
  // Reação e aviso do próprio WhatsApp não pedem resposta.
  if (!message || message.type === "reaction" || message.type === "system") return null;
  const phone = message.from && parseWhatsappPhone(message.from);
  if (!phone) return null;
  const pressed = payloadSchema.safeParse(message.button?.payload?.split(":")).data;
  return {
    id: message.id,
    phone,
    button: pressed ? { intent: pressed[0], appointmentId: pressed[1] } : null,
    text: message.text?.body ?? message.button?.text ?? "",
  };
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
