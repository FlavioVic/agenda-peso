import { describe, expect, it } from "vitest";
import { decrypt, encrypt, hashPassword, verifyPassword } from "@/server/crypto";

describe("cifra das respostas", () => {
  it("abre o que fechou e nunca repete o texto cifrado", () => {
    const first = encrypt("ferritina baixa", "consulta-1");
    expect(decrypt(first, "consulta-1")).toBe("ferritina baixa");
    expect(encrypt("ferritina baixa", "consulta-1")).not.toBe(first);
  });

  it("recusa conteúdo adulterado ou movido para outra consulta", () => {
    const payload = Buffer.from(encrypt("ferritina baixa", "consulta-1"), "base64");
    expect(() => decrypt(payload.toString("base64"), "consulta-2")).toThrow();
    payload[payload.length - 1]! ^= 1;
    expect(() => decrypt(payload.toString("base64"), "consulta-1")).toThrow();
  });
});

it("confere a senha pelo hash", async () => {
  const hash = await hashPassword("uma senha comprida");
  expect(await verifyPassword("uma senha comprida", hash)).toBe(true);
  expect(await verifyPassword("outra senha", hash)).toBe(false);
});
