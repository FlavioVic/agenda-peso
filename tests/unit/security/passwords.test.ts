import { describe, expect, it } from "vitest";
import { isAcceptablePassword } from "@/application/access/password-rules";
import { createPasswordHasher } from "@/infrastructure/security/password-hasher";
import { REFUSED_PASSWORDS } from "./refused-passwords";

const password = "tres mangas na pedra";
/** Mesmo código, conta 16 vezes mais leve, para a suíte não demorar. */
const quick = () => createPasswordHasher({ cost: 2 ** 13 });

const median = (values: number[]) => values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)]!;

async function timed(work: () => Promise<unknown>) {
  const start = performance.now();
  await work();
  return performance.now() - start;
}

describe("senha guardada", () => {
  it("usa os parâmetros exigidos e os guarda junto", async () => {
    const hash = await createPasswordHasher().hash(password);
    expect(hash).toMatch(/^scrypt\$131072\$8\$1\$[\w-]{22}\$[\w-]{43}$/);
    expect(await createPasswordHasher().verify(password, hash)).toBe(true);
  });

  it("aceita só a senha certa e nunca repete o sal", async () => {
    const hasher = quick();
    const [first, second] = [await hasher.hash(password), await hasher.hash(password)];
    expect(first).not.toBe(second);
    expect(await hasher.verify(password, first)).toBe(true);
    expect(await hasher.verify(`${password} `, first)).toBe(false);
    expect(await hasher.verify("", first)).toBe(false);
  });

  it("lê hash com parâmetro antigo e avisa que ele envelheceu", async () => {
    const old = await createPasswordHasher({ cost: 2 ** 12 }).hash(password);
    const hasher = quick();
    expect(await hasher.verify(password, old)).toBe(true);
    expect(hasher.isOutdated(old)).toBe(true);
    expect(hasher.isOutdated(await hasher.hash(password))).toBe(false);
  });

  it("trata igual a mesma letra acentuada escrita por teclados diferentes", async () => {
    const hasher = quick();
    const hash = await hasher.hash("maçã no café".normalize("NFC"));
    expect(await hasher.verify("maçã no café".normalize("NFD"), hash)).toBe(true);
  });

  it.each([
    ["nulo", null],
    ["vazio", ""],
    ["texto qualquer", "texto qualquer"],
    ["um hash cortado", "scrypt$131072$8$1$só$dois"],
    ["um hash que pediria 1 PiB", `scrypt$1099511627776$8$1$${"A".repeat(22)}$${"A".repeat(43)}`],
    ["um hash sem o fim", `scrypt$8192$8$1$${"A".repeat(22)}$`],
  ])("recusa sem quebrar quando o que está guardado é %s", async (_what, stored) => {
    expect(await quick().verify(password, stored)).toBe(false);
    expect(await quick().verify("", stored)).toBe(false);
  });

  it("gasta o mesmo tempo com e sem conta", { retry: 2, timeout: 60_000 }, async () => {
    const hasher = quick();
    const hash = await hasher.hash(password);
    const wrong: number[] = [];
    const missing: number[] = [];
    for (let round = 0; round < 50; round++) {
      wrong.push(await timed(() => hasher.verify("senha errada demais", hash)));
      missing.push(await timed(() => hasher.verify("senha errada demais", null)));
    }
    expect(Math.abs(median(wrong) - median(missing)) / median(wrong)).toBeLessThan(0.15);
  });

  it(
    "faz no máximo duas contas ao mesmo tempo, para dez entradas não derrubarem a máquina",
    { timeout: 60_000 },
    async () => {
      const hasher = createPasswordHasher();
      let peak = 0;
      const watch = setInterval(() => (peak = Math.max(peak, process.memoryUsage.rss())), 5);
      const results = await Promise.all(Array.from({ length: 10 }, () => hasher.verify(password, null)));
      clearInterval(watch);
      expect(results).toEqual(Array(10).fill(false));
      expect(peak / 2 ** 20).toBeLessThan(600);
    },
  );
});

describe("senha aceitável", () => {
  it.each([...REFUSED_PASSWORDS, ["vazia", ""] as const])("recusa %s", (_why, text) =>
    expect(isAcceptablePassword(text)).toBe(false),
  );

  it.each([
    ["com 15 letras", "quinze letras a"],
    ["com 128 letras", "mmm" + "anga ".repeat(25)],
    ["sem símbolo nem número", password],
  ])("aceita %s", (_why, text) => expect(isAcceptablePassword(text)).toBe(true));
});
