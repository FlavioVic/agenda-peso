import type { Metadata } from "next";
import Link from "next/link";
import { ConfirmButton } from "@/components/confirm-button";
import { PatientShell } from "@/components/patient-shell";
import { Ticket } from "@/components/ticket";
import { DEMO_CODE, DEMO_PHONE, isDemo } from "@/config";
import { formatPhone } from "@/domain/patient";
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
  confirmada: "Consulta confirmada",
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

async function Details({ appointment, notice }: { appointment: AppointmentView; notice?: string }) {
  const now = new Date();
  const { day, start, end } = appointment;
  const when = `${formatLongDay(day)}, ${formatTime(start)}`;

  if (appointment.status === "cancelled") {
    return (
      <>
        <h2>Consulta cancelada</h2>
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
      <div role="status">
        <h2>{notice ?? "Sua consulta"}</h2>
      </div>
      <Ticket day={day} start={start} end={end} serviceName={appointment.serviceName} mode={appointment.mode}>
        <p>{appointment.patientName}</p>
        <p>
          Código <b className={`big ${styles.code}`}>{appointment.code}</b>
        </p>
        <small>Guarde o código. Com ele e seu WhatsApp você volta a esta página.</small>
      </Ticket>
      {appointment.hasIntake && (
        <p>
          <b>Anamnese recebida.</b> Está tudo pronto para a consulta.
        </p>
      )}
      {!appointment.hasIntake && upcoming && (
        <div className={styles.next}>
          <h3>Próximo passo: sua anamnese</h3>
          <p>Conte sua rotina, histórico e objetivos antes do encontro. Assim a consulta rende mais.</p>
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
  return (
    <PatientShell title="Sua consulta de nutrição" lead="Veja, remarque ou cancele por aqui." fruit="mamao">
      {appointment ? (
        <Details appointment={appointment} notice={NOTICES[String(aviso)]} />
      ) : (
        <AccessForm example={isDemo() ? { code: DEMO_CODE, phone: formatPhone(DEMO_PHONE) } : null} />
      )}
    </PatientShell>
  );
}
