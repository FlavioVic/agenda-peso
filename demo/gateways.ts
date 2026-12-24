import type { Gateways } from "@/features/shell";
import { createFakePatientGateway } from "./fake/patient-gateway";
import { createFakeStaffGateway } from "./fake/staff-gateway";

/** O único lugar que escolhe quem responde às telas. */
export const gateways: Gateways = {
  patient: createFakePatientGateway(),
  staff: createFakeStaffGateway(),
};
