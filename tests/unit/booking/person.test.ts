import { expect, test } from "vitest";
import { PATIENT_ERRORS } from "@/application/contracts";
import { booking } from "@/content/booking";
import { problemsOf, REMEDIES } from "@/features/booking/person";

const { invalid_name, invalid_phone } = booking.errors;

test.each([
  ["Ana Souza", "11912345678", {}],
  ["Ana", "11912345678", { name: invalid_name }],
  ["   ", "", { name: invalid_name, phone: invalid_phone }],
  ["José D'Ávila", "1132345678", {}],
  ["Ana Souza", "1191234", { phone: invalid_phone }],
  ["Ana Souza", "00912345678", { phone: invalid_phone }],
])("%s, %s", (name, phone, problems) => {
  expect(problemsOf({ name, phone })).toEqual(problems);
});

test("cada recusa do contrato tem uma saída e uma frase", () => {
  for (const code of PATIENT_ERRORS.book) {
    expect(REMEDIES[code]).toBeDefined();
    expect(booking.errors[code]).toBeTruthy();
  }
});
