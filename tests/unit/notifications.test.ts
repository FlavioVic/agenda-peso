import { expect, it, vi } from "vitest";
import { intakeNotice } from "@/server/notifications";

it("o aviso leva à consulta, sem dizer de quem é", () => {
  vi.stubEnv("APP_URL", "https://consultorio.example");
  vi.stubEnv("PROFESSIONAL_EMAIL", "nutri@example.com");
  const appointment = { id: "abc", day: "2027-03-16", start: 540, patientName: "Marina Duarte" };
  const mail = intakeNotice(appointment);
  expect(mail.to).toBe("nutri@example.com");
  expect(mail.text).toContain("terça-feira, 16 de março, às 09:00");
  expect(mail.text).toContain("https://consultorio.example/entrar?consulta=abc");
  expect(JSON.stringify(mail)).not.toContain("Marina");
});
