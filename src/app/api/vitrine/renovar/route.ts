import { getServer } from "@/app/_server/server";
import { isScheduler } from "@/app/_server/scheduler";
import { codeOf, log } from "@/infrastructure/log";
import { renewShowcase } from "@/infrastructure/postgres/showcase";
import { createCipher } from "@/infrastructure/security/cipher";

const ROUTE = "/api/vitrine/renovar";
export const maxDuration = 60;

/** Toda madrugada a hospedagem chama com GET. Sem `SHOWCASE=1` este endereço não existe. */
export async function GET(request: Request): Promise<Response> {
  const { environment, dependencies } = await getServer();
  const { showcase, keys } = environment;
  if (!showcase) return reply(404);
  if (!isScheduler(request, environment)) return reply(401);
  try {
    await renewShowcase({ ...showcase, cipher: createCipher(keys.keyring), now: dependencies.clock.now() });
    return reply(204);
  } catch (error) {
    log({ level: "error", route: ROUTE, code: codeOf(error) });
    return reply(500);
  }
}

const reply = (status: number) => new Response(null, { status, headers: { "Cache-Control": "private, no-store" } });
