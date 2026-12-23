import { notFound } from "next/navigation";
import { todayAsDate } from "@/domain/scheduling/time";
import { intakePdf, intakePdfName } from "@/server/intake-pdf";
import { readIntake } from "@/server/intakes";
import { loadAppointment } from "../load";

export async function GET(_request: Request, { params }: RouteContext<"/agenda/consultas/[id]/pdf">) {
  const appointment = await loadAppointment(params);
  const intake = await readIntake(appointment.id);
  if (!intake) notFound();
  const pdf = await intakePdf({ appointment, ...intake, today: todayAsDate() });
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${intakePdfName(appointment)}"`,
      // Dados de saúde: nenhum cache no caminho pode guardar uma cópia.
      "Cache-Control": "private, no-store",
    },
  });
}
