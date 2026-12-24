import { createHash, timingSafeEqual } from "node:crypto";
import { openStaffDevice } from "@/app/_server/device-session";
import { getServer } from "@/app/_server/server";
import { attempt } from "@/application/access/limits";
import { dispatchOutbox } from "@/application/notices";
import { codeOf, log } from "@/infrastructure/log";
import type { Server } from "@/infrastructure/composition";

const ROUTE = "/api/avisos/despachar";
/** Uma limpeza por dia, seja qual for o ritmo do agendador. A conta fica no banco e vale para todos os servidores. */
const DAILY = { max: 1, windowSeconds: 24 * 3600 };

const digest = (text: string) => createHash("sha256").update(text).digest();

/** O resumo iguala o tamanho dos dois lados, e a comparação leva o mesmo tempo com uma letra certa ou com todas. */
const isAllowed = (header: string | null, secret: Buffer) =>
  timingSafeEqual(digest(header ?? ""), digest(`Bearer ${secret.toString("hex")}`));

/** O agendador do servidor chama a cada minuto: manda os e-mails ao nutricionista e apaga o que venceu. */
export async function POST(request: Request): Promise<Response> {
  const server = await getServer();
  const { origin } = await openStaffDevice(server);
  const tried = await attempt(server.dependencies.limiter, [["dispatch", origin.address]]);
  if (!tried.allowed || !isAllowed(request.headers.get("authorization"), server.environment.keys.schedulerSecret)) {
    return reply(401, { error: "unauthorized" });
  }
  await tried.giveBack();

  const mails = await dispatchOutbox(server.dependencies, (error) =>
    log({ level: "warn", route: ROUTE, requestId: origin.requestId, code: codeOf(error) }),
  );
  return reply(200, { mails, purged: await purgeOnceADay(server) });
}

async function purgeOnceADay({ dependencies, purge }: Server): Promise<boolean> {
  const { limiter } = dependencies;
  if (!(await limiter.hit("purge", DAILY)).allowed) return false;
  try {
    await purge();
    return true;
  } catch (error) {
    log({ level: "error", route: ROUTE, code: codeOf(error) });
    await limiter.release("purge");
    return false;
  }
}

const reply = (status: number, body: object) =>
  Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
