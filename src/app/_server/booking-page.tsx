import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import type { VisitKind } from "@/application/contracts";
import { TooManyRequests } from "@/application/shared/request";
import { BookingScreen } from "@/features/booking";
import { paths } from "@/features/shell/paths";
import { patientGateway } from "./gateways";
import { busy } from "./pages";

/** O título e a página pedem a mesma lista. Uma visita conta uma vez no limite de quem visita. */
const bookingOptions = cache(async () => (await patientGateway()).bookingOptions());

/** Nulo quando este endereço de rede já pediu demais. */
export async function findBookingOptions() {
  try {
    return await bookingOptions();
  } catch (error) {
    if (error instanceof TooManyRequests) return null;
    throw error;
  }
}

/** Marcar, com o tipo de consulta que o link já traz escolhido. */
export async function bookingPage(asked: VisitKind) {
  const options = await findBookingOptions();
  // Recém-instalado, ainda sem dizer quem atende: ninguém marca com ninguém.
  if (options?.responsible.professionalName === "") redirect(paths.signIn);
  return options ? <BookingScreen initial={{ ...options, asked }} /> : busy();
}
