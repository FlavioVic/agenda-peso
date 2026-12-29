import { z } from "zod";
import type { StaffGateway } from "@/application/contracts";
import type { StaffSession } from "@/application/ports";
import { fail, ok } from "@/domain/result";
import { accountTrail, countTry } from "./credentials";
import { rememberDevice } from "./known-device";
import { isAcceptablePassword } from "./password-rules";
import {
  type AccessDependencies,
  type AccessPolicy,
  createSession,
  forgetOtherDevices,
  refuseIfShared,
  requireStaff,
} from "./sessions";

const input = z.object({ current: z.string().max(1000), next: z.string().max(1000) });

export const changePassword =
  (deps: AccessDependencies, session: StaffSession, policy: AccessPolicy): StaffGateway["changePassword"] =>
  async (request) => {
    const signedIn = await requireStaff(deps, session, policy);
    refuseIfShared(policy);
    const parsed = input.safeParse(request);
    // Antes de conferir a atual: senha nova fraca não gasta tentativa.
    if (!parsed.success || !isAcceptablePassword(parsed.data.next) || parsed.data.next === parsed.data.current) {
      return fail("weak", { fieldId: "next" });
    }
    const { current, next } = parsed.data;

    const counted = await countTry(deps, session);
    if (!counted.ok) return counted;
    const { account: checked, giveBack } = counted.value;
    const trail = accountTrail(deps, session, "password_changed");
    const deny = async () => ({ ...(await trail.deny(signedIn.id)), fieldId: "current" });
    if (!(await deps.passwords.verify(current, checked.passwordHash))) return deny();
    const passwordHash = await deps.passwords.hash(next);

    // Identificador novo também para este aparelho: quem copiou o cookie dele cai junto com os outros.
    const opened = await createSession(deps, { device: signedIn.device, own: signedIn.idleUntil === null });
    const { startedAt, expiresAt } = signedIn;
    const changed = await deps.unitOfWork.changeAgenda(async (repositories) => {
      const { account, sessions, audit } = repositories;
      if ((await account.read()).passwordHash !== checked.passwordHash) return fail("wrong");
      await account.update({ passwordHash });
      await sessions.add({ ...opened.record, startedAt, expiresAt });
      await audit.append(trail.allowed(opened.record.id));
      return ok(await forgetOtherDevices(repositories, opened.record.id, deps.clock.now()));
    });
    if (!changed.ok) return deny();

    await giveBack();
    await session.keep("session", opened.token, expiresAt);
    await rememberDevice(session, deps, { bornAt: changed.value, own: false });
    return ok(null);
  };
