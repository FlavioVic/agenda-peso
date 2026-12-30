import { runErrands } from "@/app/_server/later";
import { isScheduler } from "@/app/_server/scheduler";
import { getServer } from "@/app/_server/server";
import { codeOf, log } from "@/infrastructure/log";
import type { Server } from "@/infrastructure/composition";

const ROUTE = "/api/avisos/despachar";
/** Uma limpeza por dia, seja qual for o ritmo do agendador. A conta fica no banco e vale para todos os servidores. */
const DAILY = { max: 1, windowSeconds: 24 * 3600 };

/**
 * O agendador chama: manda as mensagens aos pacientes e os e-mails ao nutricionista, pede os resumos que faltam e apaga o
 * que venceu. A cada minuto é o ideal, por `POST`. O da Vercel gratuita chama uma vez por dia e só sabe fazer `GET`.
 */
export async function POST(request: Request): Promise<Response> {
  const server = await getServer();
  // Sem limite de tentativas: o segredo tem 32 bytes sorteados, e trancar aqui deixaria qualquer um calar os avisos.
  if (!isScheduler(request, server.environment)) {
    return reply(401, { error: "unauthorized" });
  }
  return reply(200, { ...(await runErrands(server)), purged: await purgeOnceADay(server) });
}

export { POST as GET };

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
