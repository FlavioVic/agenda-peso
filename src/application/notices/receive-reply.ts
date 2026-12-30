import { issueLink } from "@/application/access/links";
import type { AppointmentRecord, Dependencies, Messenger, PatientReply } from "@/application/ports";
import { attempt } from "@/application/shared/limits";
import { automaticReplies } from "@/content/notices";
import type { ReplyIntent } from "@/domain/notices/types";
import { formatPhone } from "@/domain/patient/phone";
import { slotAt } from "@/domain/scheduling/time";

type ReplyDependencies = Pick<
  Dependencies,
  "unitOfWork" | "clock" | "tokens" | "links" | "messenger" | "assistant" | "limiter"
>;

/** Recado comprido não é "eu vou". Corta antes de gastar. */
const LONGEST = 500;

/**
 * O paciente respondeu ao aviso. Dizer que vem fica anotado na consulta. Querer mudar devolve o link, e é a pessoa que
 * muda: a IA lê o recado, mas nunca mexe na agenda. O resto é mandado para o telefone do consultório.
 *
 * O texto não é guardado. Número que não é de paciente nenhum fica sem resposta.
 */
export async function receiveReply(
  deps: ReplyDependencies,
  reply: PatientReply,
  onError: (error: unknown) => void = () => {},
): Promise<ReplyIntent | null> {
  const { messenger, limiter } = deps;
  if (!messenger) return null;
  const once = await attempt(limiter, [["replyOnce", reply.id]]);
  if (!once.allowed) return null;
  try {
    return await answerReply(deps, messenger, reply, onError);
  } catch (error) {
    // O WhatsApp manda o recado de novo, e a segunda vez precisa encontrar o lugar livre.
    await once.giveBack();
    throw error;
  }
}

async function answerReply(
  deps: ReplyDependencies,
  messenger: Messenger,
  reply: PatientReply,
  onError: (error: unknown) => void,
): Promise<ReplyIntent | null> {
  const { unitOfWork, clock, limiter } = deps;
  const { isPatient, visits } = await unitOfWork.run(async ({ patients, appointments }) => ({
    isPatient: (await patients.samePhone(reply.phone)).length > 0,
    visits: await appointments.upcomingOf(reply.phone, slotAt(clock.now())),
  }));
  if (!isPatient) return null;
  if (!(await attempt(limiter, [["replies", reply.phone]])).allowed) return null;

  const visit = findVisit(reply, visits);
  const intent = visit ? await understand(deps, reply, onError) : "other";
  await messenger.reply({ phone: reply.phone, text: await act(deps, intent, visit) });
  return intent;
}

/**
 * O botão diz de qual consulta falava. No texto solto, só há certeza quando existe uma: mãe e filho dividem o número, e
 * "eu vou" não pode valer para o outro.
 */
function findVisit({ button }: PatientReply, visits: AppointmentRecord[]): AppointmentRecord | null {
  if (button) return visits.find(({ id }) => id === button.appointmentId) ?? null;
  return visits.length === 1 ? visits[0]! : null;
}

async function understand(
  { assistant, limiter }: ReplyDependencies,
  { button, text }: PatientReply,
  onError: (error: unknown) => void,
): Promise<ReplyIntent> {
  if (button) return button.intent;
  if (!assistant || !text.trim() || text.length > LONGEST) return "other";
  if (!(await attempt(limiter, [["assistant", "practice"]])).allowed) return "other";
  try {
    return await assistant.readReply(text);
  } catch (error) {
    onError(error);
    return "other";
  }
}

const act = (deps: ReplyDependencies, intent: ReplyIntent, visit: AppointmentRecord | null): Promise<string> =>
  deps.unitOfWork.changeAgenda(async (repositories) => {
    // Enquanto a IA lia, a consulta pode ter mudado de hora, e "eu vou" era sobre a outra.
    const current = visit && (await repositories.appointments.find(visit.id));
    const isSame = current?.status === "confirmed" && current.sequence === visit?.sequence;
    if (isSame && intent === "coming") {
      await repositories.appointments.markComing(current.id);
      return automaticReplies.coming(current);
    }
    if (isSame && intent === "change") {
      const { token } = await issueLink(repositories, deps, current, "notice");
      return automaticReplies.change(deps.links.privateLink(token));
    }
    const { phone } = (await repositories.settings.read()).practice;
    return automaticReplies.other(phone && formatPhone(phone));
  });
