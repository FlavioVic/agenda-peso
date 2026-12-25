import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { NoteView } from "@/application/contracts";
import { fail, ok } from "@/domain/result";
import { createNoteKeeper } from "@/features/staff/visit/note-keeper";

const NOW = "2027-03-15T13:00:00.000Z";
const ID = "consulta";

/** Um servidor com a regra de verdade: quem está atrás recebe `conflict`. */
function createServer(text = "") {
  const server = {
    note: { text, revision: text ? 1 : 0, savedAt: null } as NoteView,
    isUp: true,
    writes: 0,
    save: async (input: { text: string; revision: number }) => {
      if (!server.isUp) throw new TypeError("Failed to fetch");
      if (input.revision !== server.note.revision) return fail("conflict");
      server.writes++;
      server.note = { text: input.text, revision: input.revision + 1, savedAt: NOW };
      return ok({ revision: server.note.revision });
    },
    load: async () => {
      if (!server.isUp) throw new TypeError("Failed to fetch");
      return server.note;
    },
  };
  return server;
}

const kept = new Map<string, string>();
const storage = {
  read: (id: string) => kept.get(id) ?? null,
  write: (id: string, value: string) => void kept.set(id, value),
  forget: (id: string) => void kept.delete(id),
};
const open = (server: ReturnType<typeof createServer>, note = server.note) =>
  createNoteKeeper({ appointmentId: ID, note, storage, save: server.save, load: server.load, now: NOW });
const wait = (milliseconds: number) => vi.advanceTimersByTimeAsync(milliseconds);

beforeEach(() => {
  vi.useFakeTimers();
  kept.clear();
});
afterEach(() => void vi.useRealTimers());

describe("salvar sozinha", () => {
  test("quem escreve sem parar também é salvo, e em poucas gravações", async () => {
    const server = createServer();
    const keeper = open(server);
    for (const length of Array.from({ length: 40 }, (_, index) => index + 1)) {
      keeper.type("a".repeat(length));
      await wait(100);
    }
    expect(server.note.text.length).toBeGreaterThan(20);
    expect(server.writes).toBeLessThan(6);
    await wait(2000);
    expect(server.note.text).toHaveLength(40);
    expect(keeper.get()).toMatchObject({ status: "saved", savedAt: NOW });
  });

  test("a letra fica no aparelho até o servidor confirmar, e some depois", async () => {
    const keeper = open(createServer());
    keeper.type("Dormiu mal");
    expect(kept.get(ID)).toContain("Dormiu mal");
    await wait(1000);
    expect(kept.size).toBe(0);
  });

  test("sem rede avisa, tenta de novo sozinha e salva quando ela volta", async () => {
    const server = createServer();
    const keeper = open(server);
    server.isUp = false;
    keeper.type("Trouxe exame");
    await wait(1000);
    expect(keeper.get().status).toBe("unsaved");
    server.isUp = true;
    await wait(3000);
    expect(server.note.text).toBe("Trouxe exame");
    expect(keeper.get().status).toBe("saved");
  });
});

describe("a aba morreu", () => {
  test("sem rede, voltar devolve o que não foi salvo", async () => {
    const server = createServer("Antes.");
    server.isUp = false;
    open(server).type("Antes. E mais isto.");
    server.isUp = true;

    const again = open(server);
    again.recover();
    expect(again.get()).toMatchObject({ text: "Antes. E mais isto.", isRecovered: true });
    await wait(10);
    expect(server.note.text).toBe("Antes. E mais isto.");
  });

  test("se alguém escreveu em outro aparelho no meio tempo, os dois textos aparecem", () => {
    const server = createServer("Antes.");
    open(server).type("Daqui");
    const again = open(server, { text: "De lá", revision: 2, savedAt: NOW });
    again.recover();
    expect(again.get()).toMatchObject({ status: "conflict", text: "Daqui", there: "De lá" });
  });

  test("até 12 horas depois ela volta; um segundo além, some da tela e do aparelho", async () => {
    const [server, hours] = [createServer("Antes."), 60 * 60_000];
    server.isUp = false;
    open(server).type("Antes. E mais isto.");
    vi.setSystemTime(Date.now() + 12 * hours);
    const inTime = open(server);
    inTime.recover();
    expect(inTime.get().text).toBe("Antes. E mais isto.");
    vi.setSystemTime(Date.now() + 1000);
    const late = open(server);
    late.recover();
    expect(late.get().text).toBe("Antes.");
    expect(kept.size).toBe(0);
  });

  test("lixo guardado não derruba a tela", () => {
    kept.set(ID, "{");
    const keeper = open(createServer("Antes."));
    keeper.recover();
    expect(keeper.get().text).toBe("Antes.");
  });
});

describe("dois aparelhos", () => {
  async function meet() {
    const server = createServer("Antes.");
    const keeper = open(server);
    server.note = { text: "De lá", revision: 2, savedAt: NOW };
    keeper.type("Daqui");
    await wait(1000);
    return { server, keeper };
  }

  test("nenhum texto se perde: a pessoa vê os dois e escolhe", async () => {
    const { server, keeper } = await meet();
    expect(keeper.get()).toMatchObject({ status: "conflict", text: "Daqui", there: "De lá" });
    expect(server.note.text).toBe("De lá");
    keeper.choose("De lá\n\nDaqui");
    await wait(10);
    expect(server.note.text).toBe("De lá\n\nDaqui");
    expect(keeper.get().status).toBe("saved");
  });

  test("ficar com o de lá não grava nada", async () => {
    const { server, keeper } = await meet();
    const { writes } = server;
    keeper.choose("De lá");
    await wait(5000);
    expect(server.writes).toBe(writes);
    expect(keeper.get()).toMatchObject({ status: "saved", text: "De lá", there: null });
    expect(kept.size).toBe(0);
  });

  test("dado novo entra quando não há nada por salvar, e nunca por cima do que se escreve", () => {
    const keeper = open(createServer("Antes."));
    keeper.accept({ text: "De lá", revision: 2, savedAt: NOW });
    expect(keeper.get().text).toBe("De lá");
    keeper.type("Daqui");
    keeper.accept({ text: "Outro", revision: 3, savedAt: NOW });
    expect(keeper.get().text).toBe("Daqui");
  });
});
