import { describe, expect, it } from "vitest";
import { formatPhone, lastFourDigits, parsePhone } from "@/domain/patient/phone";

describe("WhatsApp", () => {
  it.each([
    "(11) 95555-0100",
    "11 95555 0100",
    "11955550100",
    "+55 11 95555-0100",
    "5511955550100",
    "0055 11 95555-0100",
    "011 95555-0100",
    "  11 9 5555.0100 ",
  ])("reconhece o mesmo número em %s", (typed) => expect(parsePhone(typed)).toBe("11955550100"));

  it("não confunde o DDD 55, do Rio Grande do Sul, com o código do país", () => {
    expect(parsePhone("(55) 95555-0100")).toBe("55955550100");
    expect(parsePhone("+55 55 95555-0100")).toBe("55955550100");
  });

  it("com 12 dígitos começando em 55, só o + diz que é o país", () => {
    expect(parsePhone("55 99234-56789")).toBeNull();
    expect(parsePhone("+55 99 2345-6789")).toBe("9923456789");
    expect(parsePhone("0055 99 2345-6789")).toBe("9923456789");
    expect(parsePhone("55 11 3333-0100")).toBe("1133330100");
  });

  it("aceita fixo, que também tem WhatsApp", () => {
    expect(parsePhone("(11) 3333-0100")).toBe("1133330100");
    expect(parsePhone("+55 11 3333-0100")).toBe("1133330100");
  });

  it("aceita a faixa dos números fictícios", () => expect(parsePhone("(11) 90000-0001")).toBe("11900000001"));

  it.each([
    ["sem DDD", "95555-0100"],
    ["com DDD que não existe", "(20) 95555-0100"],
    ["outro DDD que não existe", "(10) 95555-0100"],
    ["celular sem o nono dígito", "(11) 8555-0100"],
    ["celular que não começa com 9", "(11) 85555-0100"],
    ["fixo que começa com 1", "(11) 1555-0100"],
    ["comprido demais", "(11) 95555-01000"],
    ["de Portugal", "+351 912 345 678"],
    ["dos Estados Unidos", "+1 415 555 0100"],
    ["vazio", ""],
    ["sem número", "não tenho"],
  ])("recusa número %s", (_, typed) => expect(parsePhone(typed)).toBeNull());

  it("todos os 67 DDDs do país passam, e só eles", () => {
    const valid = Array.from({ length: 100 }, (_, code) => String(code).padStart(2, "0")).filter((code) =>
      parsePhone(`+55${code}900000001`),
    );
    expect(valid).toHaveLength(67);
  });

  it("aparece como se escreve no Brasil", () => {
    expect(formatPhone("11955550100")).toBe("(11) 95555-0100");
    expect(formatPhone("1133330100")).toBe("(11) 3333-0100");
  });

  it("os 4 últimos são os que a pessoa digita para abrir as respostas", () => {
    expect(lastFourDigits("11955550107")).toBe("0107");
    expect(lastFourDigits("1133330100")).toBe("0100");
  });
});
