import { type IssuedToken, issueLink, revokeLinks } from "@/application/access/links";
import { carryUnlock, checkLastDigits, grantUnlock } from "@/application/access/unlock";
import type { PatientGateway } from "@/application/contracts";
import type { Dependencies, PatientSession } from "@/application/ports";
import { InvalidRequest, limitRequests } from "@/application/shared/request";
import { type Reader, trailEntry } from "@/application/access/trail";
import { fail, ok } from "@/domain/result";
import { findLinkedVisit, findVisitByToken, isDeviceUnlocked } from "./linked-visit";

type Deps = Pick<Dependencies, "unitOfWork" | "clock" | "ids" | "tokens" | "limiter" | "links">;

const readerOf = ({ origin }: PatientSession): Reader => ({
  actor: "patient",
  sessionId: null,
  requestId: origin.requestId,
});

async function keepBoth(session: PatientSession, { link, unlock }: { link: IssuedToken; unlock: IssuedToken | null }) {
  await session.keep("link", link.token, link.expiresAt);
  if (unlock) await session.keep("unlock", unlock.token, unlock.expiresAt);
  else await session.forget("unlock");
}

/**
 * Troca o que veio depois do `#` pela lembrança deste aparelho. `false` não diz se o link está errado, vencido ou
 * cancelado. Fora do contrato: quem chama é a rota `/c`, e não uma tela.
 */
export const openPrivateLink =
  (deps: Omit<Deps, "links">, session: PatientSession) =>
  async (token: string): Promise<boolean> => {
    // Só link errado conta. Com o limite cheio, o token nem é procurado.
    const forgive = await limitRequests(deps.limiter, ["wrongLink", session.origin.address]);
    const { unlock: known } = await session.read();
    const opened = await deps.unitOfWork.run(async (repositories) => {
      const linked = await findVisitByToken(repositories, deps, token);
      if (!linked) return null;
      const { link, appointment } = linked;
      return { link: { ...link, token }, unlock: await carryUnlock(repositories, deps, appointment, link, known) };
    });
    if (!opened) return false;
    await forgive();
    await keepBoth(session, opened);
    return true;
  };

export const privateLink =
  (deps: Deps, session: PatientSession): PatientGateway["privateLink"] =>
  async () => {
    const linked = await deps.unitOfWork.run((repositories) => findLinkedVisit(repositories, deps, session));
    const { link } = await session.read();
    if (!linked || !link) throw new InvalidRequest("Este aparelho não tem link.");
    return deps.links.privateLink(link);
  };

/** "Mandei o link para a pessoa errada". Só com as respostas abertas: senão, quem o recebeu expulsaria o dono. */
export const replaceLink =
  (deps: Deps, session: PatientSession): PatientGateway["replaceLink"] =>
  async () => {
    const replaced = await deps.unitOfWork.run(async (repositories) => {
      const linked = await findLinkedVisit(repositories, deps, session);
      if (!linked) return fail("not_found");
      if (!(await isDeviceUnlocked(repositories, deps, session, linked.link))) return fail("needs_unlock");
      const { appointment } = linked;
      await revokeLinks(repositories, deps, appointment.id);
      const link = await issueLink(repositories, deps, appointment, "booking");
      const unlock = await grantUnlock(repositories, deps, appointment, { hash: link.hash, createdBy: "booking" });
      const subject = { type: "appointment", id: appointment.id } as const;
      await repositories.audit.append(trailEntry(deps, readerOf(session), { action: "link_renewed", subject }));
      return ok({ link, unlock });
    });
    if (!replaced.ok) return replaced;
    await keepBoth(session, replaced.value);
    return ok(deps.links.privateLink(replaced.value.link.token));
  };

export const unlockAnswers =
  (deps: Deps, session: PatientSession): PatientGateway["unlockAnswers"] =>
  async (typed) => {
    const linked = await deps.unitOfWork.run((repositories) => findLinkedVisit(repositories, deps, session));
    if (!linked || !/^\d{4}$/.test(String(typed))) return fail("wrong");
    const { link, appointment } = linked;
    const checked = await checkLastDigits(deps, link, appointment.patient.phone, typed);
    // Travado, ninguém conferiu nada: insistir não pode encher uma trilha que não se apaga.
    if (!checked.ok && checked.error === "locked") return checked;
    const unlock = await deps.unitOfWork.run(async (repositories) => {
      const fact = {
        action: "answers_unlocked",
        subject: { type: "appointment", id: appointment.id },
        outcome: checked.ok ? "ok" : "denied",
      } as const;
      await repositories.audit.append(trailEntry(deps, readerOf(session), fact));
      return checked.ok ? grantUnlock(repositories, deps, appointment, link) : null;
    });
    if (!unlock) return checked;
    await session.keep("unlock", unlock.token, unlock.expiresAt);
    // O link pode ter ganhado prazo desde que este aparelho o guardou: com algo combinado, ele dura mais.
    const { link: known } = await session.read();
    if (known) await session.keep("link", known, link.expiresAt);
    return checked;
  };

/** Aparelho emprestado. O link continua aqui: a consulta aparece, as respostas não. */
export const lockAnswers =
  (
    deps: Pick<Dependencies, "unitOfWork" | "clock" | "tokens">,
    session: PatientSession,
  ): PatientGateway["lockAnswers"] =>
  async () => {
    const { unlock } = await session.read();
    if (!unlock) return;
    const hash = await deps.tokens.hash(unlock);
    await deps.unitOfWork.run(({ tokens }) => tokens.revoke([hash], deps.clock.now()));
    await session.forget("unlock");
  };
