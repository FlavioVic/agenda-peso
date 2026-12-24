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
  const shelf = new Shelf({
    read,
    wake,
    upload: (slot, _image, row, rows) => uploads.push({ slot, row, rows }),
  });
  return { shelf, uploads, read, closed, wake };
}

beforeEach(() => vi.unstubAllGlobals());
afterEach(() => vi.unstubAllGlobals());

describe("Shelf", () => {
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

  it("não pede o mesmo arquivo duas vezes, e pede de novo o que falhou", async () => {
    const { shelf, read } = setUp();
    shelf.put("key0", "9h");
    shelf.put("key1", "9h");
    await flush();
    expect(read).toHaveBeenCalledTimes(1);
    shelf.put("key0", "falta");
    await flush();
    expect(shelf.failed("falta")).toBe(true);
    shelf.put("key0", "falta");
    expect(shelf.failed("falta")).toBe(false);
    expect(read).toHaveBeenCalledTimes(3);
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
