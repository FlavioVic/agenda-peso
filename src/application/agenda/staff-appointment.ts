import type { StaffAppointment } from "@/application/contracts";
import type { AppointmentRecord } from "@/application/ports";
import type { Practice } from "@/domain/scheduling/types";

/** O que o painel vê de uma consulta. */
export const toStaffAppointment =
  ({ meetingUrl }: Pick<Practice, "meetingUrl">) =>
  ({ id, patient, kind, mode, day, start, end, status, intake }: AppointmentRecord): StaffAppointment => ({
    id,
    patient,
    kind,
    mode,
    day,
    start,
    end,
    status,
    intake,
    meetingUrl: mode === "online" ? meetingUrl : null,
  });
