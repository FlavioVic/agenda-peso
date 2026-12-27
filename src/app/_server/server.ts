import "server-only";
import { openServer, type Server } from "@/infrastructure/composition";
import { readEnvironment } from "@/infrastructure/env";
import { createLinks } from "./links";

/** Em desenvolvimento cada mudança recarrega este arquivo, e uma variável daqui abriria dez conexões por vez. */
const shared = globalThis as { agendaPeso?: Promise<Server> | undefined };

export async function getServer(): Promise<Server> {
  shared.agendaPeso ??= openServer(readEnvironment(process.env), createLinks).catch((error: unknown) => {
    // O banco pode voltar: a próxima visita tenta de novo.
    shared.agendaPeso = undefined;
    throw error;
  });
  const server = await shared.agendaPeso;
  await server.wake();
  return server;
}
