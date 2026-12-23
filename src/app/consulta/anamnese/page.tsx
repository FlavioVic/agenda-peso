import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Ticket } from "@/components/ticket";
import { isDemo } from "@/config";
import { requireAppointment } from "@/server/session";
import styles from "../consulta.module.css";
import { IntakeForm } from "./intake-form";

export const metadata: Metadata = { title: "Anamnese" };

export default async function IntakePage({ searchParams }: PageProps<"/consulta/anamnese">) {
  const appointment = await requireAppointment();
  if (appointment.hasIntake || appointment.status !== "confirmed") redirect("/consulta");
  const justBooked = (await searchParams).marcada === "1";
  return (
    <IntakeForm
      appointmentId={appointment.id}
      showExample={isDemo()}
      confirmation={
        justBooked && (
          <Ticket
            day={appointment.day}
            start={appointment.start}
            end={appointment.end}
            serviceName={appointment.serviceName}
            mode={appointment.mode}
          >
            <p>
              Código <b className={`big ${styles.code}`}>{appointment.code}</b>
            </p>
            <small>Guarde o código. Com ele e seu WhatsApp você vê, remarca ou cancela a consulta.</small>
          </Ticket>
        )
      }
    />
  );
}
