import "server-only";
import { after } from "next/server";
import { summarizeIntakes } from "@/application/intake/summarize";
import { dispatchMessages, dispatchOutbox } from "@/application/notices";
import type { Server } from "@/infrastructure/composition";
import { codeOf, log } from "@/infrastructure/log";
import { answer } from "./reply";
import { getServer } from "./server";

const reportTo = (route: string) => (error: unknown) => log({ level: "warn", route, code: codeOf(error) });

/**
 * Tudo o que o sistema faz sozinho. Cada parte se protege de rodar duas vezes ao mesmo tempo, então o agendador e quem
 * acabou de marcar podem chamar juntos. Uma que quebre não segura as outras.
 */
export async function runErrands({ dependencies }: Server) {
  const attempt = async <Outcome>(route: string, work: () => Promise<Outcome>): Promise<Outcome | null> => {
    try {
      return await work();
    } catch (error) {
      log({ level: "error", route, code: codeOf(error) });
      return null;
    }
  };
  return {
    mails: await attempt("mails", () => dispatchOutbox(dependencies, reportTo("mails"))),
    messages: await attempt("messages", () => dispatchMessages(dependencies, reportTo("messages"))),
    summaries: await attempt("summaries", () => summarizeIntakes(dependencies, reportTo("summaries"))),
  };
}

/**
 * Depois de a resposta sair. É por isto que a confirmação chega na hora em que a pessoa marca, mesmo numa hospedagem que
 * só acorda o agendador uma vez por dia. Quem marcou não espera o WhatsApp nem a IA.
 */
export const runLater = (server: Server) => after(() => runErrands(server));

/** Uma ação que pode ter criado mensagem ou resumo. O que nasceu sai logo depois da resposta. */
export async function answerThenRun<Value>(action: string, work: () => Promise<Value>) {
  const reply = await answer(action, work);
  if ("value" in reply) runLater(await getServer());
  return reply;
}
