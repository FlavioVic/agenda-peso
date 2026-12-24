import type { PatientInput } from "@/application/contracts";
import { parseName } from "@/domain/patient/name";
import { parsePhone } from "@/domain/patient/phone";
import { fail, ok, type Result } from "@/domain/result";

/** No painel, o primeiro nome basta: é o nutricionista anotando quem está na porta. */
export function checkPerson(input: PatientInput): Result<PatientInput, "invalid_name" | "invalid_phone"> {
  const name = parseName(input.name);
  if (!name) return fail("invalid_name", { fieldId: "name" });
  const phone = parsePhone(input.phone);
  return phone ? ok({ name, phone }) : fail("invalid_phone", { fieldId: "phone" });
}
