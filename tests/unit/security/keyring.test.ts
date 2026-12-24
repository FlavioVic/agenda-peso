import { describe, expect, it } from "vitest";
import { parseKeyring, readKeys } from "@/infrastructure/security/keyring";

const key = (letter: string, length = 64) => letter.repeat(length);
const good = {
  ENCRYPTION_KEYS: `2027:${key("b")},2026:${key("a")}`,
  LOOKUP_KEY: key("c"),
  SCHEDULER_SECRET: key("d"),
};

describe("chaveiro", () => {
  it("lê a chave atual e as antigas", () => {
    const keyring = parseKeyring(good.ENCRYPTION_KEYS);
    expect(keyring.current.id).toBe("2027");
    expect(keyring.all).toEqual([
      { id: "2027", bytes: Buffer.from(key("b"), "hex") },
      { id: "2026", bytes: Buffer.from(key("a"), "hex") },
    ]);
  });

  it.each([
    ["ausente", undefined],
    ["vazia", ""],
    ["sem nome", key("a")],
    ["com 31 bytes", `2026:${key("a", 62)}`],
    ["com 33 bytes", `2026:${key("a", 66)}`],
    ["fora do hexadecimal", `2026:${key("z")}`],
    ["com nome repetido", `2026:${key("a")},2026:${key("b")}`],
    ["com valor repetido", `2027:${key("a")},2026:${key("A")}`],
    ["com nome estranho", `../x:${key("a")}`],
    ["com vírgula sobrando", `2026:${key("a")},`],
  ])("recusa a partida com chave %s, sem mostrar o valor", (_case, text) => {
    const read = () => parseKeyring(text);
    expect(read).toThrow(/ENCRYPTION_KEYS/);
    expect(read).not.toThrow(/[a-z]{20}/i);
  });
});

describe("todas as chaves da partida", () => {
  it("lê as três", () => {
    const keys = readKeys(good);
    expect(keys.keyring.current.id).toBe("2027");
    expect(keys.lookupKey).toHaveLength(32);
    expect(keys.schedulerSecret).toHaveLength(32);
  });

  it.each(["ENCRYPTION_KEYS", "LOOKUP_KEY", "SCHEDULER_SECRET"] as const)("diz que falta %s", (name) => {
    expect(() => readKeys({ ...good, [name]: undefined })).toThrow(name);
  });

  it("recusa a mesma chave em dois usos", () => {
    expect(() => readKeys({ ...good, LOOKUP_KEY: key("a") })).toThrow(/LOOKUP_KEY/);
    expect(() => readKeys({ ...good, SCHEDULER_SECRET: good.LOOKUP_KEY })).toThrow(/SCHEDULER_SECRET/);
  });
});
