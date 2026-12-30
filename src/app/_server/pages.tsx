import "server-only";
import { notFound, redirect } from "next/navigation";
import { cache, type ReactNode } from "react";
import { AccessDenied } from "@/application/access";
import type { StaffGateway } from "@/application/contracts";
import { TooManyRequests } from "@/application/shared/request";
import { waitsForPerson } from "@/domain/notices/queue";
import { paths, type Path } from "@/features/shell/paths";
import { signInFor } from "@/features/sign-in/destination";
import { Busy } from "../_client/busy";
import { patientGateway, staffGateway } from "./gateways";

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

/**
 * Página do painel. Cada uma confere a sessão ao pedir os próprios dados: o layout não roda de novo quando se anda de uma
 * para outra. `undefined` é o que não existe.
 */
export async function staffPage<Data>(
  path: Path,
  load: (staff: StaffGateway) => Promise<Data | null>,
  show: (initial: Data) => ReactNode,
): Promise<ReactNode> {
  const initial = await enterStaff(path, load);
  return initial === null ? notFound() : show(initial);
}

/** Layout e páginas do painel são desenhados juntos: os dois podem descobrir que a sessão acabou. */
export async function readFrame(): Promise<{ dueNotices: number; isAutomatic: boolean } | null> {
  try {
    const staff = await staffGateway();
    const [notices, { mode }] = await Promise.all([staff.notices(), staff.sending()]);
    const isAutomatic = mode !== "manual";
    return { dueNotices: notices.filter((notice) => waitsForPerson(notice, isAutomatic)).length, isAutomatic };
  } catch (error) {
    // Quem manda para a entrada é a página, que sabe para onde voltar.
    if (error instanceof AccessDenied) return null;
    throw error;
  }
}

export async function needsSecondFactor(): Promise<boolean> {
  try {
    await (await staffGateway()).security();
    return false;
  } catch (error) {
    return error instanceof AccessDenied && error.reason === "totp_required";
  }
}

async function enterStaff<Data>(path: Path, load: (staff: StaffGateway) => Promise<Data>): Promise<Data> {
  try {
    return await load(await staffGateway());
  } catch (error) {
    if (!(error instanceof AccessDenied)) throw error;
    redirect(error.reason === "signed_out" ? signInFor(path) : paths.settings);
  }
}

/** Sem o segundo fator que a instalação exige ainda é estar dentro: o painel leva para ligar. */
export async function isSignedIn(): Promise<boolean> {
  try {
    await (await staffGateway()).security();
    return true;
  } catch (error) {
    if (!(error instanceof AccessDenied)) throw error;
    return error.reason === "totp_required";
  }
}

export const busy = () => <Busy />;
