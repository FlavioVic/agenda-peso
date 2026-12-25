import { afterEach, describe, expect, test, vi } from "vitest";
import { browserStorage, createMemoryBackend, type KeyValueStorage } from "@/infrastructure/memory";
import { at, book, patient } from "./contract/samples";

function fakeStorage(changes: Partial<KeyValueStorage> = {}) {
  const items = new Map<string, string>();
  const storage: KeyValueStorage = {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
    removeItem: (key) => void items.delete(key),
    ...changes,
  };
  return { items, storage };
}

const origin = { address: "127.0.0.1", device: "Safari no iPhone", requestId: "pedido-1" };
const refuse = () => {
  throw new DOMException("cheio", "QuotaExceededError");
};

afterEach(() => vi.unstubAllGlobals());

describe("guardar no aparelho", () => {
  test("outra página, ou outra aba já aberta, lê o que esta gravou", async () => {
    const { storage } = fakeStorage();
    const [here, there] = [createMemoryBackend({ storage }), createMemoryBackend({ storage })];
    const owner = patient();
    expect(await there.dependencies.unitOfWork.run(({ patients }) => patients.find(owner.id))).toBeNull();
    const { id } = await here.dependencies.unitOfWork.run(async (repositories) => {
      const booked = await book(repositories, {}, owner);
      const note = { appointmentId: booked.id, text: "Trabalha à noite", revision: 1, savedAt: at("09:00") };
      await repositories.notes.save(note);
      return booked;
    });
    expect((await there.dependencies.unitOfWork.run(({ notes }) => notes.find(id)))?.text).toBe("Trabalha à noite");
  });

  test("anotação, medida, resposta e segredo não aparecem no texto guardado", async () => {
    const { items, storage } = fakeStorage();
    await createMemoryBackend({ storage }).dependencies.unitOfWork.run(async (repositories) => {
      const { id: appointmentId, patientId } = await book(repositories);
      const secret = "texto-plantado";
      const submittedAt = at("09:00");
      const answers = { message: secret };
      await repositories.notes.save({ appointmentId, text: secret, revision: 1, savedAt: submittedAt });
      await repositories.intakes.append({ appointmentId, version: 1, answers, consentVersion: "1", submittedAt });
      await repositories.drafts.save({ appointmentId, answers, screenId: "day", revision: 1, savedAt: submittedAt });
      await repositories.account.update({ totpSecret: secret });
      const measured = { id: "m1", patientId, measureId: "weight", day: "2027-03-15" };
      await repositories.measurements.add([{ ...measured, value: 71.375, method: secret }], "a1");
    });
    const stored = [...items.values()].join();
    expect(stored).toContain("Ana Prado");
    expect(stored).not.toMatch(/texto-plantado|71\.375/);
  });

  test("sem depósito, ou com ele cheio no meio do uso, segue na memória", async () => {
    for (const storage of [null, fakeStorage({ setItem: refuse }).storage, fakeStorage({ getItem: refuse }).storage]) {
      const { unitOfWork } = createMemoryBackend({ storage }).dependencies;
      const { id } = await unitOfWork.run((repositories) => book(repositories));
      expect((await unitOfWork.run(({ appointments }) => appointments.find(id)))?.id).toBe(id);
    }
  });

  test("reconhece o navegador que bloqueia o depósito", () => {
    expect(browserStorage()).toBeNull();
    vi.stubGlobal("window", { localStorage: fakeStorage({ setItem: refuse }).storage });
    expect(browserStorage()).toBeNull();
    const { items, storage } = fakeStorage();
    vi.stubGlobal("window", { localStorage: storage });
    expect(browserStorage()).toBe(storage);
    expect(items.size).toBe(0);
  });

  test("entre abas, a vez é pedida ao navegador", async () => {
    const request = vi.fn((_name: string, work: () => Promise<unknown>) => work());
    vi.stubGlobal("navigator", { locks: { request } });
    const { unitOfWork } = createMemoryBackend({ storage: fakeStorage().storage }).dependencies;
    await unitOfWork.run((repositories) => book(repositories));
    expect(request).toHaveBeenCalledOnce();
    await createMemoryBackend().dependencies.unitOfWork.run((repositories) => book(repositories));
    expect(request).toHaveBeenCalledOnce();
  });

  test("recomeçar apaga dados, chave, limites e o que o aparelho lembrava", async () => {
    const { items, storage } = fakeStorage();
    const before = createMemoryBackend({ storage });
    await before.dependencies.unitOfWork.run((repositories) => book(repositories));
    await before.dependencies.limiter.hit("chave", { max: 1, windowSeconds: 60 });
    await before.patientSession(origin).keep("link", "segredo", "2999-01-01T00:00:00.000Z");
    items.set("de-outro-produto", "fica");
    await createMemoryBackend({ storage }).restart();
    expect([...items.keys()]).toEqual(["de-outro-produto"]);
    const moment = { day: "2027-03-15", start: 0 };
    expect(await before.dependencies.unitOfWork.run(({ patients }) => patients.search("", moment))).toEqual([]);
  });
});

describe("cifra, token, senha e aparelho", () => {
  test("texto cifrado copiado para outra linha, ou com um byte trocado, não abre", async () => {
    const { items, storage } = fakeStorage();
    const { unitOfWork } = createMemoryBackend({ storage }).dependencies;
    const id = await unitOfWork.run(async (repositories) => {
      const booked = await book(repositories);
      await repositories.notes.save({ appointmentId: booked.id, text: "abc", revision: 1, savedAt: at("09:00") });
      return booked.id;
    });
    const intact = items.get("agenda-peso:data")!;
    const read = () => unitOfWork.run(({ notes }) => notes.find(id));
    const { notes } = JSON.parse(intact);
    const { data } = notes[0].sealed;
    const flipped = (data[20] === "A" ? "B" : "A") + data.slice(21);
    items.set("agenda-peso:data", intact.replace(data, data.slice(0, 20) + flipped));
    await expect(read()).rejects.toThrow();
    items.set("agenda-peso:data", intact.replace('"revision":1', '"revision":2'));
    await expect(read()).rejects.toThrow();
    items.set("agenda-peso:data", intact);
    expect((await read())?.text).toBe("abc");
  });

  test("token tem 32 bytes em 43 letras e o hash é o SHA-256 conhecido", async () => {
    const { tokens } = createMemoryBackend().dependencies;
    const created = Array.from({ length: 200 }, () => tokens.create());
    expect(created.every((token) => /^[\w-]{43}$/.test(token))).toBe(true);
    expect(new Set(created).size).toBe(200);
    expect(await tokens.hash("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });

  test("senha certa entra; errada, sem hash e hash de outro formato, não", async () => {
    const { passwords } = createMemoryBackend().dependencies;
    const hash = await passwords.hash("senha bem comprida");
    expect(hash).not.toContain("senha");
    expect(await passwords.verify("senha bem comprida", hash)).toBe(true);
    for (const wrong of [null, "", "scrypt$131072$8$1$AAAA$BBBB"]) {
      expect(await passwords.verify("senha bem comprida", wrong)).toBe(false);
    }
    expect(await passwords.verify("senha bem curta", hash)).toBe(false);
  });

  test("o aparelho lembra até vencer, e um aparelho não vê o do outro", async () => {
    let now = at("09:00");
    const backend = createMemoryBackend({ clock: { now: () => now } });
    const phone = backend.patientSession(origin, "celular");
    await phone.keep("link", "um", at("10:00"));
    await phone.keep("unlock", "dois", at("12:00"));
    expect(await phone.read()).toEqual({ link: "um", unlock: "dois" });
    expect(await backend.patientSession(origin, "tablet").read()).toEqual({ link: null, unlock: null });
    now = at("10:00");
    expect(await phone.read()).toEqual({ link: null, unlock: "dois" });
    await phone.forget("unlock");
    expect(await phone.read()).toEqual({ link: null, unlock: null });
    expect(await backend.staffSession(origin).read()).toEqual({ session: null, knownDevice: null });
  });

  test("o e-mail fica na lista e não sai", async () => {
    const backend = createMemoryBackend();
    await backend.dependencies.mailer.send({ subject: "Mudança para hoje", text: "Abra a agenda." });
    expect(backend.sentMail).toEqual([{ subject: "Mudança para hoje", text: "Abra a agenda." }]);
  });
});
