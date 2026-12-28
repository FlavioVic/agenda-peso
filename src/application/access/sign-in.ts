import { z } from "zod";
import type { StaffGateway } from "@/application/contracts";
import type { StaffSession } from "@/application/ports";
import { fail, ok } from "@/domain/result";
import { accountTrail, countTry } from "./credentials";
import { rememberDevice } from "./known-device";
import { proveSecondFactor } from "./second-factor";
import { type AccessDependencies, createSession } from "./sessions";

/** Folga sobre os 128 da regra: senha comprida demais é só senha errada. */
const input = z.object({
  password: z.string().max(1000),
  code: z.string().max(100).optional(),
  trustDevice: z.boolean(),
});

export const signIn =
  (deps: AccessDependencies, session: StaffSession): StaffGateway["signIn"] =>
  async (request) => {
    const parsed = input.safeParse(request);
    if (!parsed.success) return fail("wrong");
    const { password, code, trustDevice } = parsed.data;

    const counted = await countTry(deps, session);
    if (!counted.ok) return counted;
    const { account: checked, known, giveBack } = counted.value;
    const trail = accountTrail(deps, session, "signed_in");

    // Fora da transação: a conta da senha demora de propósito e seguraria uma conexão.
    const { passwords, clock } = deps;
    let accepted: string | null = null;
    // Senha colada costuma trazer um espaço ou uma quebra de linha junto. Vale só se a digitada não servir.
    for (const attempt of new Set([password, password.trim()]))
      if (accepted === null && (await passwords.verify(attempt, checked.passwordHash))) accepted = attempt;
    if (accepted === null) return trail.deny(null);
    const renewedHash = passwords.isOutdated?.(checked.passwordHash) ? await passwords.hash(accepted) : null;
    const now = clock.now();
    const opened = await createSession(deps, { device: session.origin.device, own: trustDevice });
    const replacedToken = (await session.read()).session;
    const replacedHash = replacedToken && (await deps.tokens.hash(replacedToken));

    // Uma entrada por vez: dois pedidos com o mesmo código não podem ler o mesmo "último código usado".
    const entered = await deps.unitOfWork.changeAgenda(async (repositories) => {
      const { account, sessions, audit } = repositories;
      const { passwordHash, totpSecret, devicesValidFrom } = await account.read();
      if (passwordHash !== checked.passwordHash) return fail("wrong");

      const isExempt = trustDevice && known?.own === true && known.bornAt >= devicesValidFrom;
      if (totpSecret !== null && !isExempt) {
        if (!code) return ok({ step: "needs_code", provedAt: now } as const);
        if (!(await proveSecondFactor(repositories, deps, code))) return fail("wrong");
      }
      if (renewedHash) await account.update({ passwordHash: renewedHash });
      const replaced = replacedHash && (await sessions.find(replacedHash, now));
      if (replaced) await sessions.end(replaced.id, now);
      await sessions.add(opened.record);
      await audit.append(trail.allowed(opened.record.id));
      // Dispensar o código não prova nada: os 90 dias seguem contando de quando ele foi digitado.
      return ok({ step: "signed_in", provedAt: isExempt ? known.bornAt : now } as const);
    });
    if (!entered.ok) return trail.deny(null);

    await giveBack();
    const { step, provedAt } = entered.value;
    if (step === "signed_in") {
      await session.keep("session", opened.token, opened.record.expiresAt);
      await rememberDevice(session, deps, { bornAt: provedAt, own: trustDevice });
    }
    return ok(step);
  };
