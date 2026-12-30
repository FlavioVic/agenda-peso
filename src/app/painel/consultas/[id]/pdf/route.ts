import { openStaffDevice } from "@/app/_server/device-session";
import { file, refuseFile } from "@/app/_server/files";
import { getServer } from "@/app/_server/server";
import { staffFile } from "@/app/_server/staff-file";
import { createIntakePdf } from "@/application/staff-use-cases";
import { visit } from "@/content/visit";
import { paths } from "@/features/shell/paths";
import { intakeFileName } from "@/infrastructure/pdf";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await params;
  return staffFile("/painel/consultas/[id]/pdf", paths.visit(id), async () => {
    const server = await getServer();
    const pdf = await createIntakePdf(server.dependencies, await openStaffDevice(server), server.policy)(id);
    if (!pdf) return refuseFile(404, visit.notFound);
    const name = intakeFileName(pdf);
    return file(new Uint8Array(pdf.bytes), { type: "application/pdf", disposition: "inline", name });
  });
}
