import type { PatientGateway } from "@/application/contracts";
import { responsibleOf } from "@/application/shared/responsible";
import type { Consent, Dependencies, PatientSession, Repositories } from "@/application/ports";
import { CONSENT_VERSION, consentText } from "@/content/consent";
import { fail, ok } from "@/domain/result";
import { openIntake } from "./open-intake";

/** Aceite de um texto antigo não vale para o novo. */
export async function findConsent({ consents }: Pick<Repositories, "consents">, appointmentId: string) {
  const latest = await consents.latest(appointmentId);
  return latest?.version === CONSENT_VERSION ? latest : null;
}

export const acceptConsent =
  (
    deps: Pick<Dependencies, "unitOfWork" | "clock" | "tokens">,
    session: PatientSession,
  ): PatientGateway["acceptConsent"] =>
  (version) =>
    deps.unitOfWork.run(async (repositories) => {
      const opened = await openIntake(repositories, deps, session);
      if (!opened.ok) return fail("closed");
      if (version !== CONSENT_VERSION) return fail("stale_version");

      const { id, mode } = opened.value.appointment;
      const known = await findConsent(repositories, id);
      if (known) return ok({ acceptedAt: known.acceptedAt });
      const { practice } = await repositories.settings.read();
      const consent: Consent = {
        appointmentId: id,
        version,
        textHash: await deps.tokens.hash(consentText(responsibleOf(practice))),
        mode,
        acceptedAt: deps.clock.now(),
      };
      await repositories.consents.add(consent);
      return ok({ acceptedAt: consent.acceptedAt });
    });
