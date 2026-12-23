import { formatLongDay, formatTime } from "@/domain/scheduling/time";
import type { AppointmentView } from "./db/queries";
import { env } from "./env";

export interface Mail {
  to: string;
  subject: string;
  text: string;
}

/**
 * Aviso de que uma anamnese chegou. Sem nome nem resposta do paciente: e-mail passa por muitos
 * lugares e aparece em tela bloqueada. O conteúdo fica atrás da senha da agenda.
 */
export function intakeNotice({ id, day, start }: Pick<AppointmentView, "id" | "day" | "start">): Mail {
  return {
    to: env("PROFESSIONAL_EMAIL"),
    subject: "Uma anamnese chegou",
    text: [
      `O paciente de ${formatLongDay(day).toLowerCase()}, às ${formatTime(start)}, respondeu à anamnese.`,
      `Veja as respostas e baixe o PDF: ${new URL(`/entrar?consulta=${id}`, env("APP_URL"))}`,
    ].join("\n\n"),
  };
}

/** Modo de teste: só registra no terminal. Para enviar de verdade, ligue aqui um serviço de e-mail. */
export async function sendMail({ to, subject, text }: Mail): Promise<void> {
  console.info(`[e-mail de teste, não enviado]\nPara: ${to}\nAssunto: ${subject}\n\n${text}\n`);
}
