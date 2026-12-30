import type { AccessToken, AppointmentRecord, Dependencies, Repositories } from "@/application/ports";
import { type Failure, fail, ok, type Result } from "@/domain/result";
import { attempt, isExhausted } from "@/application/shared/limits";
import { createToken, expiriesOf, type IssuedToken } from "./links";

/*
 * O link abre a consulta. As respostas pedem ainda os 4 últimos números do WhatsApp, uma vez por aparelho:
 * link encaminhado não leva a anamnese junto.
 */

type Tokens = Pick<Repositories, "tokens">;
type TokensAndAgreements = Pick<Repositories, "tokens" | "agreements">;
type Tools = Pick<Dependencies, "tokens" | "clock">;
type Link = Pick<AccessToken, "hash" | "createdBy">;

/** Libera este aparelho, preso a este link. Quem acabou de marcar é liberado sem digitar nada. */
export async function grantUnlock(
  { tokens, agreements }: TokensAndAgreements,
  deps: Tools,
  appointment: AppointmentRecord,
  link: Link,
): Promise<IssuedToken> {
  const issued = await createToken(deps, (await expiriesOf({ agreements }, appointment)).unlock);
  await tokens.add({
    hash: issued.hash,
    appointmentId: appointment.id,
    use: "unlock",
    linkHash: link.hash,
    createdBy: link.createdBy,
    createdAt: deps.clock.now(),
    expiresAt: issued.expiresAt,
  });
  return issued;
}

/** `token` é o que este aparelho guardou. O que abriu outro link, mesmo da mesma consulta, não serve. */
export async function isUnlocked(
  { tokens }: Tokens,
  deps: Tools,
  link: Pick<AccessToken, "hash">,
  token: string | null,
): Promise<boolean> {
  const found = await findUnlock({ tokens }, deps, token);
  return found?.linkHash === link.hash;
}

/**
 * O aparelho já liberado abriu o link do lembrete: continua liberado, agora preso ao link novo.
 * Nulo quando ele não estava liberado para esta mesma consulta.
 */
export async function carryUnlock(
  repositories: TokensAndAgreements,
  deps: Tools,
  appointment: AppointmentRecord,
  link: Link,
  token: string | null,
): Promise<IssuedToken | null> {
  const found = await findUnlock(repositories, deps, token);
  return found?.appointmentId === appointment.id ? grantUnlock(repositories, deps, appointment, link) : null;
}

async function findUnlock({ tokens }: Tokens, deps: Tools, token: string | null) {
  if (!token) return null;
  const found = await tokens.find(await deps.tokens.hash(token), deps.clock.now());
  return found?.use === "unlock" ? found : null;
}

/**
 * Confere os 4 números. `locked` traz `retryAt` quando basta esperar; sem ele, foram 15 erros neste link e só um
 * link novo resolve. Chame fora de uma transação: a conta do erro precisa ficar.
 */
export async function checkLastDigits(
  { limiter }: Pick<Dependencies, "limiter">,
  link: Pick<AccessToken, "hash">,
  phone: string,
  typed: string,
): Promise<Result<null, "wrong" | "locked">> {
  const decision = await attempt(limiter, [
    ["unlockEver", link.hash],
    ["unlock", link.hash],
  ]);
  if (!decision.allowed) return refuse(decision);
  if (typed !== phone.slice(-4)) return fail("wrong");
  await decision.giveBack();
  return ok(null);
}

const refuse = ({ limit, retryAt }: { limit: string; retryAt: string }): Failure<"locked"> =>
  limit === "unlockEver" ? fail("locked") : fail("locked", { retryAt });

/**
 * Para o nutricionista ver que o paciente ficou do lado de fora. `active` são os tokens da consulta que ainda valem.
 * Chame fora de uma transação: o limitador usa outra conexão, e pedidos juntos se esperariam em círculo.
 */
export async function answersLocked(
  { limiter }: Pick<Dependencies, "limiter">,
  active: readonly AccessToken[],
): Promise<boolean> {
  const links = active.filter(({ use }) => use === "link");
  const exhausted = await Promise.all(links.map(({ hash }) => isExhausted(limiter, ["unlockEver", hash])));
  return exhausted.includes(true);
}
