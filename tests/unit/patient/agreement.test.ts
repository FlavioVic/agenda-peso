import { expect, test } from "vitest";
import { agreementItems } from "@/domain/patient/agreement";

test("cada linha é um combinado, sem linha vazia e sem o traço de quem gosta de lista", () => {
  expect(agreementItems(" Feijão no almoço \n\n- Lanche às 16h\r\n• Água\n   \n")).toEqual([
    "Feijão no almoço",
    "Lanche às 16h",
    "Água",
  ]);
  expect(agreementItems("Guarda-chuva - não esquecer")).toEqual(["Guarda-chuva - não esquecer"]);
  expect(agreementItems("")).toEqual([]);
});
