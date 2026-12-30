import { runLater } from "@/app/_server/later";
import { getServer } from "@/app/_server/server";
import { receiveReply, reopenUndelivered } from "@/application/notices";
import { codeOf, log } from "@/infrastructure/log";
import { isFromWhatsapp, readWebhook } from "@/infrastructure/whatsapp";

const ROUTE = "/api/whatsapp";
const reply = (status: number, text = "") =>
  new Response(text, { status, headers: { "Cache-Control": "no-store", "Content-Type": "text/plain" } });

/** A Meta confere uma vez, ao ligar, que este endereço é nosso. */
export async function GET(request: Request): Promise<Response> {
  const { whatsapp } = (await getServer()).environment;
  if (!whatsapp) return reply(404);
  const asked = new URL(request.url).searchParams;
  const isOurs = asked.get("hub.mode") === "subscribe" && asked.get("hub.verify_token") === whatsapp.verifyToken;
  return isOurs ? reply(200, asked.get("hub.challenge") ?? "") : reply(403);
}

/** O que os pacientes respondem e o que não foi entregue. */
export async function POST(request: Request): Promise<Response> {
  const server = await getServer();
  const { whatsapp } = server.environment;
  if (!whatsapp) return reply(404);
  const body = await request.text();
  if (!isFromWhatsapp(body, request.headers.get("x-hub-signature-256"), whatsapp.appSecret)) return reply(401);

  const { replies, undelivered } = readWebhook(body, whatsapp.phoneNumberId);
  const report = (error: unknown) => log({ level: "warn", route: ROUTE, code: codeOf(error) });
  try {
    for (const noticeId of undelivered) await reopenUndelivered(server.dependencies, noticeId);
    for (const message of replies) await receiveReply(server.dependencies, message, report);
  } catch (error) {
    // Sem o 200 a Meta manda de novo, e o que já foi tratado é reconhecido pelo id.
    log({ level: "error", route: ROUTE, code: codeOf(error) });
    return reply(500);
  }
  runLater(server);
  return reply(200);
}
