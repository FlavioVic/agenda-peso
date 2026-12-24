import "server-only";
import { cache } from "react";
import { createPatientUseCases } from "@/application/patient-use-cases";
import { createStaffUseCases } from "@/application/staff-use-cases";
import { openPatientDevice, openStaffDevice } from "./device-session";
import { getServer } from "./server";

/** `cache` vale por pedido: a página, o título e o layout dividem o mesmo gateway, e o aparelho é lido uma vez. */
export const patientGateway = cache(async () => {
  const server = await getServer();
  return createPatientUseCases(server.dependencies, await openPatientDevice(server));
});

export const staffGateway = cache(async () => {
  const server = await getServer();
  return createStaffUseCases(server.dependencies, await openStaffDevice(server), server.policy);
});
