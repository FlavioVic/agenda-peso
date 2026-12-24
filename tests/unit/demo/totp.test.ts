import { describe, expect, test } from "vitest";
import { createTotp } from "@/infrastructure/security/totp";
import { browserTotp } from "../../../demo/totp";

const server = createTotp({ lookupKey: Buffer.alloc(32, 1) });
const at = (seconds: number) => new Date(seconds * 1000).toISOString();
/** "12345678901234567890", o segredo dos vetores da RFC 6238. */
const SECRET = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";

describe("segundo fator no navegador", () => {
  test.each([
    [59, "287082"],
    [1111111109, "081804"],
    [1234567890, "005924"],
    [20000000000, "353130"],
  ])("bate com o vetor oficial e com o servidor em %i s", async (seconds, code) => {
    const step = Math.floor(seconds / 30);
    expect(await browserTotp.verify(SECRET, code, null, at(seconds))).toBe(step);
    expect(await server.verify(SECRET, code, null, at(seconds))).toBe(step);
  });

  test("aceita um passo de atraso e recusa código repetido, velho ou torto", async () => {
    expect(await browserTotp.verify(SECRET, "287 082", null, at(89))).toBe(1);
    expect(await browserTotp.verify(SECRET, "287082", 1, at(59))).toBeNull();
    expect(await browserTotp.verify(SECRET, "287082", null, at(150))).toBeNull();
    expect(await browserTotp.verify(SECRET, "", null, at(59))).toBeNull();
  });

  test("escreve o mesmo endereço, e o segredo sorteado tem 20 bytes", () => {
    const secret = browserTotp.createSecret();
    expect(secret).toMatch(/^[A-Z2-7]{32}$/);
    expect(browserTotp.uri(secret)).toBe(server.uri(secret));
  });

  test("código de recuperação vale com espaço, hífen e letra pequena", async () => {
    const [code = ""] = browserTotp.createRecoveryCodes();
    const typed = `${code.slice(0, 5)}-${code.slice(5)} `.toLowerCase();
    expect(await browserTotp.hashRecoveryCode(typed)).toBe(await browserTotp.hashRecoveryCode(code));
  });
});
