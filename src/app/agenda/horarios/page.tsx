import type { Metadata } from "next";
import { db } from "@/server/db/client";
import { listServices, loadRules } from "@/server/db/queries";
import { requireProfessional } from "@/server/session";
import { ScheduleForm } from "./schedule-form";

export const metadata: Metadata = { title: "Horários" };

export default async function SchedulePage() {
  await requireProfessional();
  const [rules, services] = await Promise.all([loadRules(db()), listServices(db())]);
  return (
    <div className="stack">
      <h2>Horários de atendimento</h2>
      <p>As mudanças valem para novos agendamentos. O que já está marcado não muda.</p>
      <ScheduleForm rules={rules} services={services.map(({ id, name, durationMinutes }) => ({ id, name, durationMinutes }))} />
    </div>
  );
}
