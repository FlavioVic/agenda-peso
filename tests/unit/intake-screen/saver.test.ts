import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { Answers, DraftInput, IntakeState } from "@/application/contracts";
import { fail, ok } from "@/domain/result";
import { PAUSE, Saver } from "@/features/intake/saver";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const state = (answers: Answers, revision: number): IntakeState => ({
  consent: { version: "1", acceptedAt: "2027-03-10T12:00:00.000Z" },
  responsible: { professionalName: "", professionalCrn: "", privacyContact: "", city: "" },
  answers,
  screenId: "goals",
  revision,
  status: "draft",
  editableUntil: "2027-03-15T12:00:00.000Z",
});

/** O servidor de mentira tem a mesma regra do de verdade: quem está atrás recebe `conflict`. */
function open(start: Answers = {}) {
  const server = { answers: start, revision: 0, isDown: false, saves: [] as DraftInput[], sent: [] as Answers[] };
  const reach = async () => {
    await vi.advanceTimersByTimeAsync(0);
    if (server.isDown) throw new Error("sem rede");
  };
  const listener = {
    onStatus: vi.fn(),
    onRefused: vi.fn(),
    onOther: vi.fn((_common: Answers, theirs: Answers) => ({
      answers: { ...theirs, message: "juntou" },
      screenId: "goals" as const,
    })),
  };
  const saver = new Saver(
    {
      intake: async () => ok(state(server.answers, server.revision)),
      saveDraft: async (input) => {
        await reach();
        server.saves.push(input);
        if (input.revision !== server.revision) return fail("conflict");
        server.answers = input.answers;
        server.revision += 1;
        return ok({ revision: server.revision, savedAt: "2027-03-10T12:00:00.000Z" });
      },
      submitIntake: async ({ answers, revision }) => {
        await reach();
        if (revision !== server.revision) return fail("conflict");
        server.sent.push(answers);
        server.answers = answers;
        server.revision = 1_000_000;
        return ok({ version: 1 });
      },
    },
    state(start, 0),
  );
  saver.listen(listener);
  return { server, listener, saver };
}

const draft = (message: string) => ({ answers: { message }, screenId: "message" as const });

test("espera a pessoa parar e grava uma vez só", async () => {
  const { server, saver } = open();
  for (const text of ["o", "oi", "oi!"]) saver.change(draft(text));
  await vi.advanceTimersByTimeAsync(PAUSE - 1);
  expect(server.saves).toHaveLength(0);
  await vi.advanceTimersByTimeAsync(1);
  expect(server.saves.map(({ answers }) => answers.message)).toEqual(["oi!"]);
});

test("um envio por vez: o que chega no meio vai no seguinte, com o número novo", async () => {
  const { server, saver } = open();
  saver.change(draft("a"));
  const first = saver.flush();
  saver.change(draft("ab"));
  await Promise.all([first, saver.flush()]);
  expect(server.saves.map(({ revision }) => revision)).toEqual([0, 1]);
  expect(server.answers).toEqual({ message: "ab" });
});

test("sem rede avisa, guarda o último texto e tenta de novo sozinho", async () => {
  const { server, saver, listener } = open();
  server.isDown = true;
  saver.change(draft("a"));
  expect(await saver.flush()).toBe(false);
  expect(listener.onStatus).toHaveBeenLastCalledWith("waiting");
  server.isDown = false;
  await vi.advanceTimersByTimeAsync(2_000);
  expect(server.answers).toEqual({ message: "a" });
  expect(listener.onStatus).toHaveBeenLastCalledWith("saved");
});

test("outro aparelho gravou antes: junta e grava o resultado", async () => {
  const { server, saver, listener } = open();
  server.answers = { sleep: "good" };
  server.revision = 4;
  saver.change(draft("a"));
  expect(await saver.flush()).toBe(true);
  expect(listener.onOther).toHaveBeenCalledWith({}, { sleep: "good" });
  expect(server.answers).toEqual({ sleep: "good", message: "juntou" });
});

test("só o número estava atrás: segue sem avisar, também depois de mandar", async () => {
  const { server, saver, listener } = open();
  expect((await saver.send({ message: "a" })).ok).toBe(true);
  saver.change(draft("ab"));
  expect(await saver.flush()).toBe(true);
  expect(server.answers).toEqual({ message: "ab" });
  expect(listener.onOther).not.toHaveBeenCalled();
});

test("mandar com resposta nova em outro aparelho para e pede para conferir", async () => {
  const { server, saver, listener } = open();
  server.answers = { sleep: "good" };
  server.revision = 4;
  expect(await saver.send({ message: "a" })).toMatchObject({ ok: false, error: "conflict" });
  expect(listener.onOther).toHaveBeenCalledOnce();
  expect(server.sent).toEqual([]);
});

test("mandar sem rede lança e não perde a vez", async () => {
  const { server, saver } = open();
  server.isDown = true;
  await expect(saver.send({ message: "a" })).rejects.toThrow("sem rede");
  server.isDown = false;
  expect((await saver.send({ message: "a" })).ok).toBe(true);
});

test("mandar sem rede devolve à fila o que faltava salvar", async () => {
  const { server, saver } = open();
  server.isDown = true;
  saver.change(draft("alergia a camarão"));
  await vi.advanceTimersByTimeAsync(PAUSE);
  await expect(saver.send({ message: "alergia a camarão" })).rejects.toThrow("sem rede");
  server.isDown = false;
  expect(await saver.flush()).toBe(true);
  expect(server.answers).toEqual({ message: "alergia a camarão" });
});

test("depois de mandar sem rede, ele tenta gravar sozinho", async () => {
  const { server, saver } = open();
  server.isDown = true;
  saver.change(draft("a"));
  await expect(saver.send({ message: "a" })).rejects.toThrow("sem rede");
  server.isDown = false;
  await vi.advanceTimersByTimeAsync(2_000);
  expect(server.answers).toEqual({ message: "a" });
});
