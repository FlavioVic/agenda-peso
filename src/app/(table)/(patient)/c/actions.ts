"use server";

import { openPatientDevice } from "@/app/_server/device-session";
import { answer } from "@/app/_server/reply";
import { getServer } from "@/app/_server/server";
import { openPrivateLink } from "@/application/patient-use-cases";

/** Troca o segredo do link pelo cookie deste aparelho. Não conta se ele valia: a resposta é igual nos dois casos. */
export async function openLink(token: string) {
  return answer("openLink", async () => {
    const server = await getServer();
    await openPrivateLink(server.dependencies, await openPatientDevice(server))(String(token));
    return null;
  });
}
