import { describe, expect, it } from "vitest";
import { decodeBase32, encodeBase32 } from "@/infrastructure/security/base32";
import { createTotp } from "@/infrastructure/security/totp";

const totp = createTotp({ lookupKey: Buffer.alloc(32, 1) });
const at = (seconds: number) => new Date(seconds * 1000).toISOString();

describe("base32", () => {
  // RFC 4648, seção 10, sem o preenchimento.
  it.each([
    ["", ""],
    ["f", "MY"],
    ["fo", "MZXQ"],
    ["foo", "MZXW6"],
    ["foob", "MZXW6YQ"],
    ["fooba", "MZXW6YTB"],
    ["foobar", "MZXW6YTBOI"],
  ])("%s", (text, encoded) => {
    expect(encodeBase32(Buffer.from(text))).toBe(encoded);
    expect(decodeBase32(encoded).toString()).toBe(text);
  });

  it("recusa letra fora do alfabeto", () => expect(() => decodeBase32("MZ1W6")).toThrow());
});

describe("código do aplicativo", () => {
  const secret = encodeBase32(Buffer.from("12345678901234567890"));

  // RFC 6238, apêndice B, SHA-1. A tabela traz 8 números; os 6 do aplicativo são os últimos.
  it.each([
    [59, "94287082"],
    [1111111109, "07081804"],
    [1111111111, "14050471"],
    [1234567890, "89005924"],
    [2000000000, "69279037"],
    [20000000000, "65353130"],
  ])("bate com o vetor oficial em %i s", async (seconds, code) => {
    expect(await totp.verify(secret, code.slice(2), null, at(seconds))).toBe(Math.floor(seconds / 30));
  });

  it("aceita um passo para cada lado e nenhum além", async () => {
    // Passo 37037036: de 1111111080 a 1111111109.
    const code = "081804";
    const step = 37037036;
    for (const [seconds, expected] of [
      [step * 30 - 31, null],
      [step * 30 - 30, step],
      [step * 30 + 59, step],
      [step * 30 + 60, null],
    ] as const) {
      expect(await totp.verify(secret, code, null, at(seconds))).toBe(expected);
    }
  });

  it("não aceita duas vezes o mesmo passo, nem um anterior ao último", async () => {
    const step = 37037036;
    expect(await totp.verify(secret, "081804", step - 1, at(1111111109))).toBe(step);
    expect(await totp.verify(secret, "081804", step, at(1111111109))).toBeNull();
    expect(await totp.verify(secret, "081804", step + 1, at(1111111109))).toBeNull();
  });

  it("aceita o espaço que o aplicativo mostra e recusa o resto", async () => {
    expect(await totp.verify(secret, "081 804", null, at(1111111109))).not.toBeNull();
    for (const code of ["", "81804", "0818040", "08180a", "08.804", "-81804"]) {
      expect(await totp.verify(secret, code, null, at(1111111109))).toBeNull();
    }
  });
});

describe("ligar no aplicativo", () => {
  it("cria um segredo de 20 bytes, diferente a cada vez", () => {
    expect(decodeBase32(totp.createSecret())).toHaveLength(20);
    expect(totp.createSecret()).not.toBe(totp.createSecret());
  });

  it("monta o endereço que o aplicativo lê no QR", () => {
    const uri = new URL(totp.uri("JBSWY3DPEHPK3PXP"));
    expect(uri.href.startsWith("otpauth://totp/Agenda%20Peso?")).toBe(true);
    expect(Object.fromEntries(uri.searchParams)).toEqual({
      secret: "JBSWY3DPEHPK3PXP",
      issuer: "Agenda Peso",
      algorithm: "SHA1",
      digits: "6",
      period: "30",
    });
    expect(uri.href).not.toContain("+");
  });
});

describe("códigos de recuperação", () => {
  it("são 8, de 50 bits, sem letra que se confunde com número", () => {
    const codes = totp.createRecoveryCodes();
    expect(new Set(codes).size).toBe(8);
    for (const code of codes) expect(code).toMatch(/^[A-Z2-7]{10}$/);
  });

  it("vale digitar em minúscula, com espaço ou com hífen", async () => {
    const hash = await totp.hashRecoveryCode("ABCDE23456");
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    for (const typed of ["abcde23456", " ABCDE-23456 ", "abcde 23456"]) {
      expect(await totp.hashRecoveryCode(typed)).toBe(hash);
    }
    expect(await totp.hashRecoveryCode("ABCDE23457")).not.toBe(hash);
  });

  it("só confere com a chave desta instalação", async () => {
    const elsewhere = createTotp({ lookupKey: Buffer.alloc(32, 2) });
    expect(await elsewhere.hashRecoveryCode("ABCDE23456")).not.toBe(await totp.hashRecoveryCode("ABCDE23456"));
  });
});
