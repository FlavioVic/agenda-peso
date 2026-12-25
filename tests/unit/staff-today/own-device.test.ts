import { beforeEach, describe, expect, it, vi } from "vitest";
import { forgetNotes, hasNotes, noteStorage, setOwnDevice } from "@/features/staff/shell/own-device";

/** `Object.keys` de um `Storage` traz as chaves guardadas, e é com ele que o código procura as anotações. */
function fakeStorage() {
  const storage = Object.create({
    getItem: (key: string) => storage[key] ?? null,
    setItem: (key: string, value: string) => void (storage[key] = value),
    removeItem: (key: string) => void delete storage[key],
  }) as Record<string, string>;
  return storage;
}

describe("anotação guardada no aparelho", () => {
  let local: Record<string, string>;
  let session: Record<string, string>;
  beforeEach(() => {
    vi.stubGlobal("localStorage", (local = fakeStorage()));
    vi.stubGlobal("sessionStorage", (session = fakeStorage()));
    return () => vi.unstubAllGlobals();
  });

  it("só sobrevive a fechar o navegador no aparelho que é só da pessoa", () => {
    noteStorage.write("a", "texto");
    expect([Object.keys(local).length, Object.keys(session).length]).toEqual([0, 1]);
    setOwnDevice(true);
    noteStorage.write("b", "texto");
    expect(Object.keys(local).some((key) => key.endsWith(":b"))).toBe(true);
  });

  it("entrou de novo e respondeu outra coisa sobre o aparelho: o texto ainda é achado", () => {
    setOwnDevice(true);
    noteStorage.write("a", "escrito antes de a sessão vencer");
    setOwnDevice(false);
    expect(noteStorage.read("a")).toBe("escrito antes de a sessão vencer");
    noteStorage.forget("a");
    expect(hasNotes()).toBe(false);
  });

  it("sair apaga nos dois lugares, e só as anotações", () => {
    noteStorage.write("a", "texto");
    setOwnDevice(true);
    noteStorage.write("b", "texto");
    expect(hasNotes()).toBe(true);
    forgetNotes();
    expect(hasNotes()).toBe(false);
    expect(Object.keys(local)).toHaveLength(1);
  });

  it("navegador que recusa guardar não trava nada", () => {
    vi.stubGlobal("localStorage", undefined);
    vi.stubGlobal("sessionStorage", undefined);
    noteStorage.write("a", "texto");
    expect([noteStorage.read("a"), hasNotes()]).toEqual([null, false]);
  });
});
