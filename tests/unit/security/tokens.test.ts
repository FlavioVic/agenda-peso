import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { tokenService as tokens } from "@/infrastructure/security/token-service";
import { createValueSigner } from "@/infrastructure/security/value-signer";

describe("token do link e da sessão", () => {
  it("tem 32 bytes em base64url e nunca se repete", () => {
    const made = Array.from({ length: 1000 }, () => tokens.create());
    expect(new Set(made).size).toBe(1000);
    for (const token of made) {
      expect(token).toMatch(/^[\w-]{43}$/);
      expect(Buffer.from(token, "base64url")).toHaveLength(32);
    }
  });

  it("vira SHA-256 em hexadecimal", async () => {
    // FIPS 180-4, mensagem "abc".
    expect(await tokens.hash("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    const token = tokens.create();
    expect(await tokens.hash(token)).toBe(createHash("sha256").update(token).digest("hex"));
  });
});

describe("valor assinado", () => {
  const signer = createValueSigner(Buffer.alloc(32, 7));

  it("devolve o que assinou", () => expect(signer.read(signer.sign("a.b-c_d"))).toBe("a.b-c_d"));

  it("recusa valor trocado, assinatura trocada, outra chave e lixo", () => {
    const signed = signer.sign("aparelho.2026");
    const other = createValueSigner(Buffer.alloc(32, 8));
    for (const forged of [
      signed.replace("2026", "2036"),
      signed.slice(0, -1) + (signed.endsWith("A") ? "B" : "A"),
      signed.slice(0, -1),
      signed + "A",
      other.sign("aparelho.2026"),
      "aparelho.2026",
      ".",
      "",
      null,
    ]) {
      expect(signer.read(forged)).toBeNull();
    }
  });
});
