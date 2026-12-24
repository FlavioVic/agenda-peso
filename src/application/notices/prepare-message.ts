import { issueLink } from "@/application/access/links";
import { id as idSchema } from "@/application/shared/schemas";
import type { StaffGateway } from "@/application/contracts";
import type { Dependencies } from "@/application/ports";
import { patientMessages } from "@/content/notices";
import { makesSense } from "@/domain/notices/queue";
import { PATIENT_NOTICE_KINDS } from "@/domain/notices/types";
import { whatsappUrl } from "@/domain/notices/whatsapp";
import { firstName } from "@/domain/patient/name";
import { fail, ok } from "@/domain/result";

/**
 * Escreve a mensagem e devolve o endereço que abre o WhatsApp com ela. Nada sai daqui: quem envia é a pessoa.
 * Vai pela fila da agenda para dois toques seguidos não criarem dois avisos, e para a consulta não mudar no meio.
 */
export const prepareMessage =
  ({
    unitOfWork,
    clock,
    ids,
    tokens,
    links,
  }: Pick<Dependencies, "unitOfWork" | "clock" | "ids" | "tokens" | "links">): StaffGateway["prepareMessage"] =>
  (appointmentId, kind) =>
    unitOfWork.changeAgenda(async (repositories) => {
      const now = clock.now();
      // Endereço digitado à mão chega aqui, e o Postgres lança em id que não é UUID.
      if (!idSchema.safeParse(appointmentId).success) return fail("not_found");
      const appointment = await repositories.appointments.find(appointmentId);
      if (!appointment) return fail("not_found");
      if (!PATIENT_NOTICE_KINDS.includes(kind) || !makesSense(kind, appointment, now)) return fail("stale");

      const { notices, settings } = repositories;
      let noticeId = (await notices.findOpen(appointmentId, kind))?.id;
      if (!noticeId) {
        noticeId = ids.next();
        // O fato aqui é o pedido, e pedir de novo é outro fato: a mesma mensagem pode sair duas vezes.
        await notices.enqueue([{ id: noticeId, key: `asked:${noticeId}`, kind, appointmentId, dueAt: now }]);
      }
      await notices.setStatus(noticeId, "prepared", now);

      const { token } = await issueLink(repositories, { clock, tokens }, appointment, "notice");
      const text = patientMessages[kind]({
        patientFirstName: firstName(appointment.patient.name),
        professionalName: (await settings.read()).practice.professionalName,
        day: appointment.day,
        start: appointment.start,
        link: links.privateLink(token),
        asksAnswers: appointment.kind === "first" && appointment.intake !== "sent",
      });
      return ok({ noticeId, whatsappUrl: whatsappUrl(appointment.patient.phone, text), text });
    });
