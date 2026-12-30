import { z } from "zod";
import type { StaffGateway } from "@/application/contracts";
import type { Dependencies, StaffSession } from "@/application/ports";
import { requiredLine } from "@/application/shared/schemas";
import { fail, ok } from "@/domain/result";
import { accountTrail, countTry } from "./credentials";
import { rememberDevice } from "./known-device";
import { isAcceptablePassword } from "./password-rules";
import { type AccessDependencies, type AccessPolicy, createSession, forgetOtherDevices } from "./sessions";

const secrets = z.object({ setupCode: z.string().max(200), password: z.string().max(1000) });
const person = z.object({
  professionalName: requiredLine(200),
  professionalCrn: requiredLine(200),
  city: requiredLine(200),
  privacyContact: requiredLine(200),
});

/** Ninguém criou a senha ainda, e quem instalou deixou um código para isso. */
export const isFirstAccess = async (
  { unitOfWork }: Pick<Dependencies, "unitOfWork">,
  { setupCode }: AccessPolicy,
): Promise<boolean> =>
  Boolean(setupCode) && (await unitOfWork.run(({ account }) => account.read())).passwordHash === "";

/**
 * O consultório recém-instalado: quem tem o código cria a senha e diz quem atende. Vale uma vez só, porque com senha
 * criada o código não abre mais nada, e as tentativas contam junto com as da entrada.
 */
export const firstAccess =
  (deps: AccessDependencies, session: StaffSession, policy: AccessPolicy): StaffGateway["firstAccess"] =>
  async (request) => {
    const parsed = secrets.safeParse(request);
    if (!parsed.success || !(await isFirstAccess(deps, policy))) return fail("wrong");
    const { setupCode, password } = parsed.data;
    if (!isAcceptablePassword(password)) return fail("weak");
    const written = person.safeParse(request);
    if (!written.success) return fail("invalid", { fieldId: String(written.error.issues[0]!.path[0]) });

    const counted = await countTry(deps, session);
    if (!counted.ok) return counted;
    const trail = accountTrail(deps, session, "password_changed");
    // Os hashes, e não os textos: o tempo de comparar não conta quantas letras estavam certas.
    const [typed, right] = await Promise.all([setupCode.trim(), policy.setupCode!].map(deps.tokens.hash));
    if (typed !== right) return trail.deny(null);

    const passwordHash = await deps.passwords.hash(password);
    const opened = await createSession(deps, { device: session.origin.device, own: false });
    const now = deps.clock.now();
    const created = await deps.unitOfWork.changeAgenda(async (repositories) => {
      const { account, settings, sessions, audit } = repositories;
      // Dois ao mesmo tempo com o mesmo código: só o primeiro cria.
      if ((await account.read()).passwordHash !== "") return fail("wrong");
      await account.update({ passwordHash });
      const { rules, practice } = await settings.read();
      await settings.save({ rules, practice: { ...practice, ...written.data } });
      await sessions.add(opened.record);
      await audit.append(trail.allowed(opened.record.id));
      return ok(await forgetOtherDevices(repositories, opened.record.id, now));
    });
    if (!created.ok) return created;
    await counted.value.giveBack();
    await session.keep("session", opened.token, opened.record.expiresAt);
    await rememberDevice(session, deps, { bornAt: created.value, own: false });
    return ok(null);
  };
