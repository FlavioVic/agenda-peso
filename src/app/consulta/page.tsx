import type { Metadata } from "next";
import Link from "next/link";
import { ConfirmButton } from "@/components/confirm-button";
import { PatientShell } from "@/components/patient-shell";
import { Ticket } from "@/components/ticket";
import { canPatientChange } from "@/domain/scheduling/availability";
import { formatDuration, formatLongDay, formatTime, minutesUntil, TIME_ZONE } from "@/domain/scheduling/time";
import { db } from "@/server/db/client";
import { type AppointmentView, loadRules } from "@/server/db/queries";
import { currentAppointment } from "@/server/session";
import { AccessForm } from "./access-form";
import { cancelMine, leaveAppointment } from "./actions";
import styles from "./consulta.module.css";

export const metadata: Metadata = { title: "Minha consulta" };

const NOTICES: Record<string, string> = {
  remarcada: "Consulta remarcada",
  anamnese: "Anamnese enviada",
  "nao-cancelada": "Não deu para cancelar pela página",
};

function calendarUrl({ day, start, end }: AppointmentView) {
  const stamp = (minutes: number) => `${day.replaceAll("-", "")}T${formatTime(minutes).replace(":", "")}00`;
  const query = new URLSearchParams({
    action: "TEMPLATE",
    text: "Consulta de nutrição",
    dates: `${stamp(start)}/${stamp(end)}`,
    ctz: TIME_ZONE,
  });
  return `https://calendar.google.com/calendar/render?${query}`;
}

async function Details({ appointment }: { appointment: AppointmentView }) {
  const now = new Date();
  const { day, start, end } = appointment;
  const when = `${formatLongDay(day)}, ${formatTime(start)}`;

  if (appointment.status === "cancelled") {
    return (
      <>
        <p>{when}. O horário voltou a ficar livre.</p>
        <div>
          <Link className="button primary" href="/">
            Marcar outra consulta
          </Link>
        </div>
      </>
    );
  }

  const rules = await loadRules(db());
  const upcoming = minutesUntil(day, start, now) > 0;
  const canChange = canPatientChange(rules, day, start, now);
  return (
    <>
      <Ticket day={day} start={start} end={end} serviceName={appointment.serviceName} mode={appointment.mode}>
        <p>{appointment.patientName}</p>
        <p>
          Código <b className={`big ${styles.code}`}>{appointment.code}</b>
        </p>
        <small>Guarde o código. Com ele e seu WhatsApp você volta a esta página.</small>
      </Ticket>
      {appointment.hasIntake && (
        <p>
          <b>Anamnese recebida.</b> No dia, leve seus exames recentes.
        </p>
      )}
      {!appointment.hasIntake && upcoming && (
        <div className={styles.next}>
          <h2>Falta a sua anamnese</h2>
          <p>São poucas perguntas rápidas, para a consulta render mais.</p>
          <Link className="button primary" href="/consulta/anamnese">
            Preencher a anamnese
          </Link>
        </div>
      )}
      {canChange && (
        <div className="row">
          <Link className="button" href="/consulta/remarcar">
            Remarcar
          </Link>
          <ConfirmButton label="Cancelar consulta" title="Cancelar esta consulta?" confirmLabel="Sim, cancelar" action={cancelMine}>
            {when}. O horário volta a ficar livre para outras pessoas.
          </ConfirmButton>
          <a className="button" href={calendarUrl(appointment)} target="_blank" rel="noopener">
            Pôr no Google Agenda
          </a>
        </div>
      )}
      {!canChange && (
        <p className="muted">
          {upcoming
            ? `Faltam menos de ${formatDuration(rules.changeNoticeMinutes)}. Para mudar agora, fale direto com o consultório.`
            : "Esta consulta já passou."}
        </p>
      )}
      <form action={leaveAppointment}>
        <button className="quiet">Sair desta consulta</button>
      </form>
    </>
  );
}

export default async function AppointmentPage({ searchParams }: PageProps<"/consulta">) {
  const { aviso } = await searchParams;
  const appointment = await currentAppointment();
  if (!appointment) {
    return (
      <PatientShell title="Abra sua consulta" lead="Use o código que apareceu na confirmação e o seu WhatsApp." photo="folha">
        <AccessForm />
      </PatientShell>
    );
  }
  const title = appointment.status === "cancelled" ? "Consulta cancelada" : (NOTICES[String(aviso)] ?? "Sua consulta");
  return (
    <PatientShell title={title} photo="folha">
      <Details appointment={appointment} />
    </PatientShell>
  );
}
