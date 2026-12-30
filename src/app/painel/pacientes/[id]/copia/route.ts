import { openStaffDevice } from "@/app/_server/device-session";
import { file, refuseFile } from "@/app/_server/files";
import { getServer } from "@/app/_server/server";
import { staffFile } from "@/app/_server/staff-file";
import { createPatientCopy } from "@/application/staff-use-cases";
import { patient } from "@/content/patients";
import { paths } from "@/features/shell/paths";
import { copyFileName, copyNames } from "@/infrastructure/pdf";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await params;
  return staffFile("/painel/pacientes/[id]/copia", paths.patient(id), async () => {
    const server = await getServer();
    const session = await openStaffDevice(server);
    const copy = await createPatientCopy(server.dependencies, session, server.policy, copyNames)(id);
    if (!copy) return refuseFile(404, patient.edit.errors.not_found);
    const name = copyFileName(copy.day);
    return file(new Uint8Array(copy.bytes), { type: "application/zip", disposition: "attachment", name });
  });
}
