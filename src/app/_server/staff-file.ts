import "server-only";
import { AccessDenied } from "@/application/access";
import { staffShell } from "@/content/today";
import type { Path } from "@/features/shell/paths";
import { signInFor } from "@/features/sign-in/destination";
import { refusalFor, refuseFile } from "./files";

/** Um arquivo do painel. Quem perdeu a sessão é avisado e levado a entrar de novo. */
export async function staffFile(route: string, backTo: Path, build: () => Promise<Response>): Promise<Response> {
  try {
    return await build();
  } catch (error) {
    if (!(error instanceof AccessDenied)) return refusalFor(route, error);
    if (error.reason === "totp_required") return refuseFile(403, staffShell.sessionEnded);
    // Quem abriu numa aba parada não fica preso num texto solto: depois de ler, vai entrar.
    return refuseFile(401, staffShell.sessionEnded, { Refresh: `2; url=${signInFor(backTo)}` });
  }
}
