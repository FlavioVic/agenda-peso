import { describe, expect, it } from "vitest";
import { contactErrors, formatPhone, normalizePhone, patientContact, professionalContact } from "@/domain/patient";

const valid = { name: "Marina Duarte", phone: "(11) 95555-0100", email: " Marina@Example.com ", consent: true };

describe("contato do paciente", () => {
  it("compara o mesmo WhatsApp digitado de jeitos diferentes", () => {
    for (const phone of ["(11) 95555-0100", "+55 11 95555 0100", "11955550100"]) expect(normalizePhone(phone)).toBe("11955550100");
    // DDD 55, do Rio Grande do Sul, não pode ser confundido com o código do país.
    expect(normalizePhone("(55) 95555-0100")).toBe("55955550100");
    expect(formatPhone("1155550100")).toBe("(11) 5555-0100");
  });

  it("limpa os dados válidos", () => {
    expect(patientContact.parse(valid)).toMatchObject({ phone: "11955550100", email: "marina@example.com" });
  });

  it("explica cada erro", () => {
    const result = patientContact.safeParse({ name: "Marina", phone: "123", email: "x", consent: false });
    expect(Object.keys(contactErrors(result.error!)).sort()).toEqual(["consent", "email", "name", "phone"]);
  });

  it("no encaixe, o e-mail é opcional", () => {
    expect(professionalContact.parse({ name: "Marina", phone: valid.phone, email: "" }).email).toBeNull();
  });
});
