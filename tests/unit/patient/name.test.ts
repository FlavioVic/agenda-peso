import { describe, expect, it } from "vitest";
import { firstName, foldText, isFullName, parseName, patientKey, searchText } from "@/domain/patient/name";

describe("nome", () => {
  it("tira espaço sobrando e mantém como a pessoa escreveu", () => {
    expect(parseName("  Ana   Paula  de Souza ")).toBe("Ana Paula de Souza");
    expect(parseName("José D’Ávila-Nunes")).toBe("José D’Ávila-Nunes");
  });

  it("junta o acento que o iPhone às vezes manda separado", () => {
    expect(parseName("Jose\u0301 Lima")).toBe("José Lima");
  });

  it.each([
    ["vazio", "   "],
    ["só pontuação", "--"],
    ["um número de telefone", "11 95555-0100"],
    ["comprido demais", "a".repeat(121)],
  ])("recusa %s", (_, typed) => expect(parseName(typed)).toBeNull());

  it("quebra de linha e caractere invisível não entram no nome", () => {
    expect(parseName("Lia\u200b\nPrado\u0000")).toBe("Lia Prado");
  });

  it("aceita até 120 letras", () => expect(parseName("a".repeat(120))).toHaveLength(120));

  it("sabe quando falta o sobrenome", () => {
    expect(isFullName("Lia Prado")).toBe(true);
    expect(isFullName("Lia")).toBe(false);
    expect(isFullName("Lia P")).toBe(true);
    expect(isFullName("Lia -")).toBe(false);
  });

  it("chama pelo primeiro nome", () => {
    expect(firstName("Ana Paula de Souza")).toBe("Ana");
    expect(firstName("Lia")).toBe("Lia");
  });
});

describe("cadastro repetido", () => {
  const phone = "11955550100";

  it("é o mesmo nome no mesmo WhatsApp, sem olhar acento, caixa, espaço nem apóstrofo", () => {
    const key = patientKey("Íris D'Ávila Conceição", phone);
    for (const name of ["iris davila conceicao", "ÍRIS  D’ÁVILA CONCEIÇÃO", "Iris D'Avila Conceicao"]) {
      expect(patientKey(name, phone)).toBe(key);
    }
  });

  it("não é quando muda o nome ou o número: mãe e filha usam o mesmo WhatsApp", () => {
    expect(patientKey("Ana Souza", phone)).not.toBe(patientKey("Lia Souza", phone));
    expect(patientKey("Ana Souza", phone)).not.toBe(patientKey("Ana Souza", "11955550101"));
  });
});

describe("busca", () => {
  const found = (name: string, query: string) => patientKey(name, "11955550100").includes(searchText(query));

  it("acha sem acento, sem caixa e por um pedaço do nome", () => {
    expect(found("Íris Conceição", "conceicao")).toBe(true);
    expect(found("Iris Conceicao", "ÍRIS conc")).toBe(true);
    expect(found("Íris Conceição", "marta")).toBe(false);
  });

  it("acha pelo telefone, inteiro ou só o fim, com ou sem pontuação", () => {
    expect(found("Íris", "(11) 95555-0100")).toBe(true);
    expect(found("Íris", "+55 11 95555-0100")).toBe(true);
    expect(found("Íris", "5555-01")).toBe(true);
    expect(found("Íris", "0100")).toBe(true);
    expect(found("Íris", "0199")).toBe(false);
  });

  it("vazia traz todos", () => {
    expect(searchText("   ")).toBe("");
    expect(found("Íris", "")).toBe(true);
  });

  it("troca hífen por espaço e tira o resto da pontuação", () => {
    expect(foldText(" João-Pedro, o 2º ")).toBe("joao pedro o 2o");
  });
});
