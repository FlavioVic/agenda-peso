import { describe, expect, it } from "vitest";
import { decrypt, encrypt } from "@/infrastructure/security/aes-gcm";
import { createCipher } from "@/infrastructure/security/cipher";
import { parseKeyring } from "@/infrastructure/security/keyring";

const hex = (text: string) => Buffer.from(text, "hex");
const oldKey = "a".repeat(64);
const newKey = "b".repeat(64);
const context = { table: "notes", id: "0a1b2c3d-0000-4000-8000-000000000001", version: 3 };
const secret = "Alergia a camarão, desde criança";

/** draft-mcgrew-gcm-test-01: dois dos casos com chave de 32 bytes, um de 40 bytes e outro de 52. */
const VECTORS = [
  {
    key: "abbccddef00112233445566778899aababbccddef00112233445566778899aab",
    iv: "73616c74616e640169766563",
    extra: "17405e67156f3126dd0db99b",
    plain: "45080028732c00004006e9f90a0106120a01038f06b88023dd6bafbecb71260250101f646d540001",
    body: "f2d69ecdbd5a0d5b8d5ef38bad4da58d1f278fde98ef67549d524a3018d9a57ff4d3a31ce673119e",
    tag: "451626c2415771e3b7eebca614c89b35",
  },
  {
    key: "6c6567616c697a656d6172696a75616e61616e64646f69746265666f72656961",
    iv: "7475726e333021696765746d",
    extra: "796b6963ffffffffffffffff",
    plain:
      "45000030da3a00008001df3bc0a80005c0a800010800c6cd02000700616263646566676869" + "6a6b6c6d6e6f707172737401020201",
    body:
      "f97ab2aa356d8edce17644ac8c78e25dd24dedbb29ebf1b64a274b39b49c3a864cd3d78ca4" + "ae68a32b42458fb57dbe821dcc63b9",
    tag: "d0937ba2945f669368661a329fb4c053",
  },
];

describe("AES-256-GCM", () => {
  it.each(VECTORS)("bate com o vetor publicado de nonce $iv", ({ key, iv, extra, plain, body, tag }) => {
    const sealed = encrypt(hex(key), hex(iv), hex(plain), hex(extra));
    expect(sealed.toString("hex")).toBe(iv + tag + body);
    expect(decrypt(hex(key), sealed, hex(extra)).toString("hex")).toBe(plain);
  });
});

describe("cifra dos registros", () => {
  const cipher = createCipher(parseKeyring(`2026:${oldKey}`));

  it("abre o que fechou, com acento, emoji e texto vazio", async () => {
    for (const text of [secret, "", "\u{1f96d}\n\tção"]) {
      expect(await cipher.open(await cipher.seal(text, context), context)).toBe(text);
    }
  });

  it("nunca repete o texto cifrado nem deixa o original à vista", async () => {
    const sealed = await Promise.all(Array.from({ length: 200 }, () => cipher.seal(secret, context)));
    expect(new Set(sealed.map(({ data }) => data)).size).toBe(200);
    expect(new Set(sealed.map(({ data }) => data.slice(0, 16))).size).toBe(200);
    expect(Buffer.from(sealed[0]!.data, "base64").includes("camar")).toBe(false);
  });

  it("não abre se qualquer byte mudar", async () => {
    const sealed = await cipher.seal(secret, context);
    const bytes = Buffer.from(sealed.data, "base64");
    for (let index = 0; index < bytes.length; index++) {
      const changed = Buffer.from(bytes);
      changed[index]! ^= 1;
      await expect(cipher.open({ ...sealed, data: changed.toString("base64") }, context)).rejects.toThrow();
    }
  });

  it("não abre cortado, vazio nem com a marca de autenticação encurtada", async () => {
    const sealed = await cipher.seal(secret, context);
    const bytes = Buffer.from(sealed.data, "base64");
    for (const size of [0, 11, 12, 20, 27, 28, bytes.length - 1]) {
      const data = bytes.subarray(0, size).toString("base64");
      await expect(cipher.open({ ...sealed, data }, context)).rejects.toThrow();
    }
  });

  it.each([
    ["outra versão", { ...context, version: 4 }],
    ["outra linha", { ...context, id: "0a1b2c3d-0000-4000-8000-000000000002" }],
    ["outra tabela", { ...context, table: "measurements" }],
  ])("não abre em %s", async (_where, elsewhere) => {
    await expect(cipher.open(await cipher.seal(secret, context), elsewhere)).rejects.toThrow();
  });

  it("fecha com a primeira chave e abre com todas", async () => {
    const before = await cipher.seal(secret, context);
    const rotated = createCipher(parseKeyring(`2027:${newKey},2026:${oldKey}`));
    expect(await rotated.open(before, context)).toBe(secret);
    expect((await rotated.seal(secret, context)).keyId).toBe("2027");
  });

  it("diz o nome da chave que falta, sem mostrar chave nem texto", async () => {
    const sealed = await cipher.seal(secret, context);
    const other = createCipher(parseKeyring(`2027:${newKey}`));
    const error: Error = await other.open(sealed, context).then(
      () => expect.fail("abriu sem a chave"),
      (reason: Error) => reason,
    );
    expect(error.message).toContain("2026");
    expect(error.message).not.toContain(newKey);
    expect(error.message).not.toContain(sealed.data);
  });
});
