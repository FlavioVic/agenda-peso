import { openPatientDevice } from "@/app/_server/device-session";
import { file, refusalFor, refuseFile } from "@/app/_server/files";
import { getServer } from "@/app/_server/server";
import { calendarFile } from "@/application/patient-use-cases";
import { appointment, calendarText } from "@/content/appointment";

export async function GET(): Promise<Response> {
  try {
    const server = await getServer();
    const calendar = await calendarFile(server.dependencies, await openPatientDevice(server))();
    if (calendar === null) return refuseFile(404, appointment.noLink.title);
    return file(calendar, {
      type: "text/calendar; charset=utf-8",
      disposition: "attachment",
      name: calendarText.fileName,
    });
  } catch (error) {
    return refusalFor("/consulta/calendario", error);
  }
}
