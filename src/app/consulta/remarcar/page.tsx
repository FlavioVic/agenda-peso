import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PatientShell } from "@/components/patient-shell";
import { RescheduleForm } from "@/components/reschedule-form";
import { canPatientChange } from "@/domain/scheduling/availability";
import { formatLongDay, formatTime } from "@/domain/scheduling/time";
import { db } from "@/server/db/client";
import { loadRules } from "@/server/db/queries";
import { rescheduleOptions } from "@/server/offers";
import { requireAppointment } from "@/server/session";
import { rescheduleMine } from "../actions";

export const metadata: Metadata = { title: "Remarcar" };

export default async function ReschedulePage() {
  const appointment = await requireAppointment();
  const { day, start, status } = appointment;
  if (status !== "confirmed" || !canPatientChange(await loadRules(db()), day, start, new Date())) redirect("/consulta");
  return (
    <PatientShell title="Remarque sua consulta" lead="O horário atual continua seu até você confirmar a mudança." photo="folha">
      <h2>Escolha o novo dia e horário</h2>
      <p>
        Hoje sua consulta está em{" "}
        <b>
          {formatLongDay(day)}, {formatTime(start)}
        </b>
        .
      </p>
      <RescheduleForm available={await rescheduleOptions("patient", appointment)} backHref="/consulta" action={rescheduleMine} />
    </PatientShell>
  );
}
