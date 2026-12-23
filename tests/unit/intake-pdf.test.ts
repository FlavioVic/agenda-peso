import { describe, expect, it } from "vitest";
import { EXAMPLE_ANSWERS } from "@/domain/intake/example";
import type { Answers } from "@/domain/intake/types";
import { intakePdf, intakePdfName } from "@/server/intake-pdf";

const appointment = {
  day: "2027-03-16",
  start: 540,
  patientName: "José D'Ávila 🍎",
  patientPhone: "11955550107",
  patientEmail: null,
  serviceName: "Primeira consulta",
  mode: "online" as const,
};
const render = (answers: Answers) =>
  intakePdf({ appointment, answers, submittedAt: new Date("2027-03-15T12:00:00Z"), today: new Date(2027, 2, 15) });

describe("PDF da anamnese", () => {
  it("é gerado com a ficha completa e com a mínima", async () => {
    const minimal: Answers = { name: "José", birthDate: "10/10/1990", sexAtBirth: "Masculino", takesMedication: "Não", allergy: "Não" };
    for (const answers of [EXAMPLE_ANSWERS, minimal]) {
      expect((await render(answers)).subarray(0, 5).toString()).toBe("%PDF-");
    }
  });

  it("aceita uma resposta maior que uma página", async () => {
    const pdf = await render({ ...EXAMPLE_ANSWERS, motivation: "Quero ter mais energia no dia a dia. ".repeat(160) });
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
  });

  it("tem nome de arquivo sem acentos nem símbolos", () => {
    expect(intakePdfName(appointment)).toBe("anamnese-jose-davila-2027-03-16.pdf");
    expect(intakePdfName({ ...appointment, patientName: "李" })).toBe("anamnese-2027-03-16.pdf");
  });
});
