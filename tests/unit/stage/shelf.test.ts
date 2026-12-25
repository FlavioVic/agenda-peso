import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Shelf } from "@/features/stage/shelf";

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

function setUp(height = 1920) {
  const uploads: { slot: string; row: number; rows: number }[] = [];
  const closed = vi.fn();
  vi.stubGlobal("createImageBitmap", () => Promise.resolve({ width: 1080, height, close: closed }));
  const read = vi.fn((path: string) =>
    path === "falta" ? Promise.reject(new Error("404")) : Promise.resolve(new Blob(["1234"])),
  );
  const wake = vi.fn();
  const canDraw = vi.fn(() => true);
  const shelf = new Shelf({
    read,
    wake,
    canDraw,
    upload: (slot, _image, row, rows) => uploads.push({ slot, row, rows }),
  });
  return { shelf, uploads, read, closed, wake, canDraw };
}

beforeEach(() => vi.unstubAllGlobals());
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("Shelf", () => {
  it("imagem aberta antes de haver mesa serve ao primeiro lugar que a pedir, sem ir à rede de novo", async () => {
    const { shelf, read } = setUp(256);
    shelf.open("a");
    shelf.open("a");
    await flush();
    shelf.put("amb0", "a");
    await flush();
    shelf.pump();
    expect(shelf.has("amb0", "a")).toBe(true);
    expect(read).toHaveBeenCalledOnce();
  });

  it("imagem aberta que nenhum lugar pediu é devolvida", async () => {
    vi.useFakeTimers();
    const { shelf, closed } = setUp();
    shelf.open("a");
    await vi.advanceTimersByTimeAsync(4000);
    expect(closed).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(2000);
    expect(closed).toHaveBeenCalledOnce();
  });

  it("enquanto o desenho compila nada conta como pronto, e o laço continua", async () => {
    const { shelf, canDraw } = setUp(256);
    canDraw.mockReturnValue(false);
    shelf.put("amb0", "a");
    await flush();
    expect(shelf.pump()).toBe(true);
    expect(shelf.has("amb0", "a")).toBe(false);
    canDraw.mockReturnValue(true);
    expect(shelf.pump()).toBe(false);
    expect(shelf.has("amb0", "a")).toBe(true);
  });

  it("sobe uma imagem grande em quatro faixas, uma por chamada", async () => {
    const { shelf, uploads, closed } = setUp();
    shelf.put("amb0", "a");
    await flush();
    for (let frame = 0; frame < 3; frame += 1) expect(shelf.pump()).toBe(true);
    expect(shelf.has("amb0", "a")).toBe(false);
    expect(shelf.pump()).toBe(false);
    expect(shelf.has("amb0", "a")).toBe(true);
    expect(uploads.map(({ row }) => row)).toEqual([0, 480, 960, 1440]);
    expect(uploads.reduce((sum, { rows }) => sum + rows, 0)).toBe(1920);
    expect(closed).toHaveBeenCalledOnce();
  });

  it("uma imagem que perdeu o lugar no caminho não sobe", async () => {
    const { shelf, uploads } = setUp();
    shelf.put("key0", "9h");
    shelf.put("key0", "10h");
    await flush();
    shelf.pump(Infinity);
    expect(uploads).toHaveLength(4);
    expect(shelf.has("key0", "9h")).toBe(false);
    expect(shelf.has("key0", "10h")).toBe(true);
  });

  it("não pede o mesmo arquivo duas vezes", async () => {
    const { shelf, read } = setUp();
    shelf.put("key0", "9h");
    shelf.put("key1", "9h");
    await flush();
    expect(read).toHaveBeenCalledTimes(1);
  });

  it("imagem que falha é pedida quatro vezes, cada vez mais longe, e não a cada quadro", async () => {
    vi.useFakeTimers();
    const { shelf, read, wake } = setUp();
    // Como no palco: a imagem chegou ou falhou, desenha de novo e pede de novo.
    wake.mockImplementation(() => shelf.put("key0", "falta"));
    shelf.put("key0", "falta");
    await vi.advanceTimersByTimeAsync(900);
    expect(shelf.failed("falta")).toBe(true);
    expect(read).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(read).toHaveBeenCalledTimes(4);
    await vi.advanceTimersByTimeAsync(600_000);
    expect(read).toHaveBeenCalledTimes(4);
    // A hora andou no painel: tenta mais uma vez.
    shelf.put("key0", "falta");
    expect(read).toHaveBeenCalledTimes(5);
  });

  it("a rede voltou: a imagem sobe e a falha é esquecida", async () => {
    vi.useFakeTimers();
    const { shelf, read, wake } = setUp();
    read.mockImplementationOnce(() => Promise.reject(new TypeError("Failed to fetch")));
    wake.mockImplementation(() => shelf.put("key0", "9h"));
    shelf.put("key0", "9h");
    await vi.advanceTimersByTimeAsync(1100);
    shelf.pump(Infinity);
    expect(shelf.has("key0", "9h")).toBe(true);
    expect(shelf.failed("9h")).toBe(false);
  });

  it("depois de perder a memória de vídeo, sobe de novo sem ir à rede", async () => {
    const { shelf, read } = setUp(480);
    shelf.put("height0", "h");
    await flush();
    shelf.pump();
    shelf.forget();
    expect(shelf.has("height0", "h")).toBe(false);
    shelf.put("height0", "h");
    await flush();
    shelf.pump();
    expect(shelf.has("height0", "h")).toBe(true);
    expect(read).toHaveBeenCalledTimes(1);
  });
});
