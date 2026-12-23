import type { Metadata } from "next";
import Link from "next/link";
import { ConfirmButton } from "@/components/confirm-button";
import { formatPhone } from "@/domain/patient";
import { formatLongDay, formatTime, minutesUntil, todayAsDate } from "@/domain/scheduling/time";
import { readIntake } from "@/server/intakes";
import { acknowledge, cancelForPatient } from "../../actions";
import { IntakeSummary } from "./intake-summary";
import { loadAppointment } from "./load";
import { MarkSeen } from "./mark-seen";

export const metadata: Metadata = { title: "Consulta" };

export default async function AppointmentPage({ params }: PageProps<"/agenda/consultas/[id]">) {
  const appointment = await loadAppointment(params);
  const { id, day, start, end, patientName, patientPhone, patientEmail } = appointment;
  const intake = await readIntake(id);
  const now = new Date();
  const canChange = appointment.status === "confirmed" && minutesUntil(day, start, now) > 0;
  return (
    <>
      {appointment.isNew && <MarkSeen action={acknowledge.bind(null, id)} />}
      <div className="stack">
        <div>
          <Link href={`/agenda?dia=${day}`}>Voltar para a agenda do dia</Link>
        </div>
        <h1>{patientName}</h1>
        <p className="big">
          {formatLongDay(day)}, {formatTime(start)} às {formatTime(end)}
        </p>
        {appointment.status === "cancelled" && (
          <p>
            <span className="tag">Cancelada</span>
          </p>
        )}
        <p>
          {appointment.serviceName}, {appointment.mode}
          <br />
          <a href={`https://wa.me/55${patientPhone}`} target="_blank" rel="noopener noreferrer">
            {formatPhone(patientPhone)}
          </a>
          {patientEmail && (
            <>
              <br />
              <a href={`mailto:${patientEmail}`}>{patientEmail}</a>
            </>
          )}
          <br />
          <span className="muted">Código {appointment.code}</span>
        </p>
        {canChange && (
          <div className="row">
            <Link className="button" href={`/agenda/consultas/${id}/remarcar`}>
              Remarcar
            </Link>
            <ConfirmButton
              label="Cancelar consulta"
              title="Cancelar esta consulta?"
              confirmLabel="Sim, cancelar"
              action={cancelForPatient.bind(null, id)}
            >
              {patientName}, {formatLongDay(day)}, {formatTime(start)}. O horário volta a ficar livre. O paciente não é avisado: fale com
              ele.
            </ConfirmButton>
          </div>
        )}
        {!intake && (
          <p className="notice">
            Anamnese ainda não respondida. O paciente preenche em “Minha consulta”, com o código {appointment.code} e o próprio WhatsApp.
          </p>
        )}
      </div>
      {intake && (
        <IntakeSummary name={patientName} answers={intake.answers} today={todayAsDate(now)} pdfUrl={`/agenda/consultas/${id}/pdf`} />
      )}
    </>
  );
}
