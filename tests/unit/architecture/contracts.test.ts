import { expect, test } from "vitest";
import { PATIENT_ERRORS, STAFF_ERRORS } from "@/application/contracts";
import { createFakePatientGateway } from "../../../demo/fake/patient-gateway";
import { createFakeStaffGateway } from "../../../demo/fake/staff-gateway";

test.each([
  ["paciente", PATIENT_ERRORS, createFakePatientGateway()],
  ["painel", STAFF_ERRORS, createFakeStaffGateway()],
])("toda lista de erros do %s pertence a um método que existe", (_side, errors, gateway) => {
  expect(Object.keys(gateway)).toEqual(expect.arrayContaining(Object.keys(errors)));
});
