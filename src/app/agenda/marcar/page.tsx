import type { Metadata } from "next";
import { parseTime } from "@/domain/scheduling/time";
import { offeredServices } from "@/server/offers";
import { requireProfessional } from "@/server/session";
import styles from "../agenda.module.css";
import { dayFromQuery } from "../load";
import { NewAppointmentForm } from "./new-appointment-form";

export const metadata: Metadata = { title: "Marcar consulta" };

export default async function NewAppointmentPage({ searchParams }: PageProps<"/agenda/marcar">) {
  await requireProfessional();
  const { dia, hora } = await searchParams;
  const wanted = { day: dayFromQuery(dia), start: parseTime(String(hora ?? "")) };
  const { services } = await offeredServices("professional", { focusDay: wanted.day });
  return (
    <div className={`stack ${styles.narrow}`}>
      <h2>Marcar consulta</h2>
      <NewAppointmentForm services={services} wanted={wanted} />
    </div>
  );
}
