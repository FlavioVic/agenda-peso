import { file, refusalFor, refuseFile } from "@/app/_server/files";
import { openStaffDevice } from "@/app/_server/device-session";
import { getServer } from "@/app/_server/server";
import { AccessDenied } from "@/application/access";
import { createIntakePdf } from "@/application/staff-use-cases";
import { staffShell } from "@/content/today";
import { visit } from "@/content/visit";
import { paths } from "@/features/shell/paths";
import { signInFor } from "@/features/sign-in/destination";
import { intakeFileName } from "@/infrastructure/pdf";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await params;
  try {
    const server = await getServer();
    const pdf = await createIntakePdf(server.dependencies, await openStaffDevice(server), server.policy)(id);
    if (!pdf) return refuseFile(404, visit.notFound);
    return file(new Uint8Array(pdf.bytes), {
      type: "application/pdf",
      disposition: "inline",
      name: intakeFileName(pdf),
    });
  } catch (error) {
    if (!(error instanceof AccessDenied)) return refusalFor("/painel/consultas/[id]/pdf", error);
    if (error.reason === "totp_required") return refuseFile(403, staffShell.sessionEnded);
    // Quem abriu numa aba parada não fica preso num texto solto: depois de ler, vai entrar.
    return refuseFile(401, staffShell.sessionEnded, { Refresh: `2; url=${signInFor(paths.visit(id))}` });
  }
}
