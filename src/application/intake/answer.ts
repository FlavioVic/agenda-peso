import { z } from "zod";
import { limitLink } from "@/application/booking/linked-visit";
import type { PatientGateway } from "@/application/contracts";
import type { Dependencies, PatientSession } from "@/application/ports";
import { parseRequest } from "@/application/shared/request";
import { responsibleOf } from "@/application/shared/responsible";
import { revision } from "@/application/shared/schemas";
import { CONSENT_VERSION } from "@/content/consent";
import { compareAnswers } from "@/domain/intake/changes";
import { type Answers, SCREEN_IDS } from "@/domain/intake/types";
import { cleanAnswers, parseAnswers } from "@/domain/intake/validation";
import { fail, ok } from "@/domain/result";
import { startsAt } from "@/domain/scheduling/appointment";
import { findConsent } from "./consent";
import { contextOf, openIntake, readStored } from "./open-intake";

/** Só a forma. O que cada resposta pode ser é regra do domínio, que apaga o que não conhece. */
const submission = z.object({
  answers: z.record(z.string(), z.unknown()),
  revision,
});
const draftInput = submission.extend({ screenId: z.enum(SCREEN_IDS) });

type Deps = Pick<Dependencies, "unitOfWork" | "clock" | "tokens" | "limiter">;

const isSame = (a: Answers, b: Answers) => compareAnswers(a, b).length === 0;

export const intake =
  (deps: Omit<Deps, "limiter">, session: PatientSession): PatientGateway["intake"] =>
  () =>
    deps.unitOfWork.run(async (repositories) => {
      const opened = await openIntake(repositories, deps, session);
      if (!opened.ok) return opened;
      const { appointment } = opened.value;
      const { latest, draft, revision } = await readStored(repositories, appointment.id);
      const consent = await findConsent(repositories, appointment.id);
      const { practice } = await repositories.settings.read();
      return ok({
        consent: { version: CONSENT_VERSION, acceptedAt: consent?.acceptedAt ?? null },
        responsible: responsibleOf(practice),
        answers: draft?.answers ?? latest?.answers ?? {},
        screenId: draft?.screenId ?? null,
        revision,
        status: appointment.intake,
        editableUntil: startsAt(appointment),
      });
    });

export const saveDraft =
  (deps: Deps, session: PatientSession): PatientGateway["saveDraft"] =>
  async (input) => {
    const { answers: typed, screenId, revision } = parseRequest(draftInput, input);
    await limitLink(deps, session, "saveDraft");
    return deps.unitOfWork.run(async (repositories) => {
      // Aparelho sem liberação não tem tela para gravar. Se chegou aqui, ela caiu enquanto a pessoa escrevia.
      const opened = await openIntake(repositories, deps, session);
      if (!opened.ok) return fail("closed");
      const { appointment } = opened.value;
      await repositories.appointments.hold(appointment.id);
      if (!(await findConsent(repositories, appointment.id))) return fail("consent_missing");

      const now = deps.clock.now();
      const answers = cleanAnswers(typed, contextOf(appointment, now));
      const stored = await readStored(repositories, appointment.id);
      const current = stored.draft?.answers ?? stored.latest?.answers;
      const savedAt = stored.draft?.savedAt ?? stored.latest?.submittedAt ?? now;
      const isUnchanged = current !== undefined && isSame(current, answers);
      if (revision !== stored.revision) {
        // A gravação anterior chegou e a resposta dela se perdeu: não há conflito nenhum.
        return isUnchanged ? ok({ revision: stored.revision, savedAt }) : fail("conflict");
      }
      // Reler o que já foi mandado não é corrigir.
      if (isUnchanged && !stored.draft) return ok({ revision, savedAt });

      const draft = {
        appointmentId: appointment.id,
        answers,
        screenId,
        revision: (stored.draft?.revision ?? 0) + 1,
        savedAt: now,
      };
      const saved = await repositories.drafts.save(draft);
      return saved.ok ? ok({ revision: revision + 1, savedAt: now }) : saved;
    });
  };

export const submitIntake =
  (deps: Deps, session: PatientSession): PatientGateway["submitIntake"] =>
  async (input) => {
    const { answers: typed, revision } = parseRequest(submission, input);
    await limitLink(deps, session, "submitIntake");
    return deps.unitOfWork.run(async (repositories) => {
      const opened = await openIntake(repositories, deps, session);
      if (!opened.ok) return fail("closed");
      const { appointment } = opened.value;
      await repositories.appointments.hold(appointment.id);
      const consent = await findConsent(repositories, appointment.id);
      if (!consent) return fail("consent_missing");

      const now = deps.clock.now();
      const answers = parseAnswers(typed, contextOf(appointment, now));
      const stored = await readStored(repositories, appointment.id);
      const isCurrent = revision === stored.revision;
      if (answers.ok && stored.latest && isSame(stored.latest.answers, answers.value)) {
        // Mandou duas vezes, ou abriu para corrigir e deixou como estava: continua uma versão só.
        if (isCurrent) await repositories.drafts.remove(appointment.id);
        return ok({ version: stored.latest.version });
      }
      if (!isCurrent) return fail("conflict");
      if (!answers.ok) return answers;

      const version = (stored.latest?.version ?? 0) + 1;
      const sent = await repositories.intakes.append({
        appointmentId: appointment.id,
        version,
        answers: answers.value,
        consentVersion: consent.version,
        submittedAt: now,
      });
      if (!sent.ok) return sent;
      await repositories.drafts.remove(appointment.id);
      return ok({ version });
    });
  };
