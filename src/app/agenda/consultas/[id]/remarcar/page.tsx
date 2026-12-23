import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { RescheduleForm } from "@/components/reschedule-form";
import { formatLongDay, formatTime, minutesUntil } from "@/domain/scheduling/time";
import { rescheduleOptions } from "@/server/offers";
import { rescheduleForPatient } from "../../../actions";
import styles from "../../../agenda.module.css";
import { loadAppointment } from "../load";

export const metadata: Metadata = { title: "Remarcar" };

export default async function ReschedulePage({ params }: PageProps<"/agenda/consultas/[id]/remarcar">) {
  const appointment = await loadAppointment(params);
  const { id, day, start, status, patientName } = appointment;
  const back = `/agenda/consultas/${id}`;
  if (status !== "confirmed" || minutesUntil(day, start, new Date()) <= 0) redirect(back);
  return (
    <div className={`stack ${styles.narrow}`}>
      <h2>Remarcar {patientName}</h2>
      <p>
        Hoje está em{" "}
        <b>
          {formatLongDay(day)}, {formatTime(start)}
        </b>
        .
      </p>
      <RescheduleForm
        available={await rescheduleOptions("professional", appointment)}
        backHref={back}
        action={rescheduleForPatient.bind(null, id)}
      />
    </div>
  );
}
