import { findLink } from "@/application/access/links";
import { isUnlocked } from "@/application/access/unlock";
import type { AccessToken, AppointmentRecord, Dependencies, PatientSession, Repositories } from "@/application/ports";
import { limitRequests } from "@/application/shared/request";

export interface LinkedVisit {
  link: AccessToken;
  appointment: AppointmentRecord;
}

type Tools = Pick<Dependencies, "tokens" | "clock">;

export async function findVisitByToken(
  repositories: Pick<Repositories, "tokens" | "appointments">,
  tools: Tools,
  token: string | null,
): Promise<LinkedVisit | null> {
  const link = await findLink(repositories, tools, token);
  const appointment = link && (await repositories.appointments.find(link.appointmentId));
  return appointment && { link, appointment };
}

/** A consulta do link que este aparelho guardou, conferida no banco a cada pedido. Nulo quando ele não vale. */
export const findLinkedVisit = async (
  repositories: Pick<Repositories, "tokens" | "appointments">,
  tools: Tools,
  session: PatientSession,
) => findVisitByToken(repositories, tools, (await session.read()).link);

export const isDeviceUnlocked = async (
  repositories: Pick<Repositories, "tokens">,
  tools: Tools,
  session: PatientSession,
  link: AccessToken,
) => isUnlocked(repositories, tools, link, (await session.read()).unlock);

/** A conta é do link, e não do endereço: numa rede de celular cabe muita gente. */
export async function limitLink(
  { limiter, tokens }: Pick<Dependencies, "limiter" | "tokens">,
  session: PatientSession,
  limit: "saveDraft" | "submitIntake" | "reschedule" | "cancel",
) {
  const { link } = await session.read();
  if (link) await limitRequests(limiter, [limit, await tokens.hash(link)]);
}
