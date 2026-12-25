import { describe, expect, it, vi } from "vitest";
import { Director } from "@/features/stage/director";
import { daylight } from "@/features/stage/light";
import type { CellPatch, Slot } from "@/features/stage/shot";
import type { StageState } from "@/features/stage/types";

vi.mock("@/features/stage/manifest.generated", () => {
  const day = [...Array.from({ length: 23 }, (_, index) => 420 + 30 * index), "lamp"];
  const rect = [0, 0, 8, 8];
  return {
    MANIFEST: {
      booking: { keys: day },
      goals: {
        keys: [480],
        cells: { portrait: { "goals-1": rect, "goals-2": rect }, landscape: { "goals-1": rect, "goals-2": rect } },
      },
      consent: { keys: [420] },
      birth: { keys: [540], glow: true, opening: 0.3 },
      obstacles: { keys: [600] },
      sleep: { keys: ["lamp"] },
      empty: { keys: [1020] },
    },
  };
});

const FRAME = 1000 / 60;

function table({ arrives = () => true }: { arrives?: (path: string) => boolean } = {}) {
  const held = new Map<Slot, string>();
  const baked: CellPatch[][] = [];
  const director = new Director("portrait", {
    shelf: {
      put: (slot, path) => void held.set(slot, path),
      has: (slot, path) => held.get(slot) === path && arrives(path),
      failed: () => false,
      fetch: () => Promise.resolve(new Blob()),
    },
    shrink: () => undefined,
    bake: (cells) => void baked.push([...cells]),
  });
  let now = 0;
  const run = (milliseconds: number) => {
    const frames = [director.frame(now)];
    const end = now + milliseconds;
    while (now < end) {
      now = Math.min(end, now + FRAME);
      frames.push(director.frame(now));
    }
    return frames.flatMap(({ shot, moving }) => (shot ? [{ ...shot, moving }] : []));
  };
  const show = (state: StageState, next: StageState | null = null) => director.show(state, next, now);
  return { director, held, baked, run, show };
}

const last = <T>(items: T[]): T => {
  const item = items.at(-1);
  if (!item) throw new Error("Nenhum quadro.");
  return item;
};

describe("as horas", () => {
  it("anda até a hora pedida e pousa no quadro grande dela", () => {
    const { run, show, held } = table();
    show({ scene: "booking", minutes: 480 });
    run(100);
    show({ scene: "booking", minutes: 1050 });
    const frames = run(1300);
    const azimuths = frames.map(({ table: side }) => side.light.azimuth);
    for (const [index, azimuth] of azimuths.entries()) expect(azimuth).toBeLessThanOrEqual(azimuths[index - 1] ?? 360);
    const rest = last(frames);
    expect(rest.walk).toBeNull();
    expect(held.get(`key${rest.table.key}`)).toBe("scenes/booking/portrait/key-1050.avif");
    expect(rest.table.light).toEqual(daylight(21).light);
  });

  it("mudar de hora no meio não dá salto", () => {
    const { run, show } = table();
    show({ scene: "booking", minutes: 480 });
    run(100);
    show({ scene: "booking", minutes: 1050 });
    const first = run(450);
    show({ scene: "booking", minutes: 600 });
    const all = [...first, ...run(1500)].map(({ table: side }) => side.light.azimuth);
    const steps = all.slice(1).map((azimuth, index) => Math.abs(azimuth - (all[index] ?? azimuth)));
    expect(Math.max(...steps)).toBeLessThan(4);
  });

  it("enquanto a folha de horas não chega, a hora nova dissolve direto", () => {
    const { run, show } = table({ arrives: (path) => !path.endsWith("low.avif") });
    show({ scene: "booking", minutes: 480 });
    run(100);
    show({ scene: "booking", minutes: 720 });
    const frames = run(400);
    expect(frames.some(({ arriving }) => arriving)).toBe(true);
    expect(last(frames).table.light.azimuth).toBeCloseTo(daylight(10).light.azimuth, 6);
  });

  it("na primeira visita o sol corre do amanhecer até a hora da tela, e um toque encerra", () => {
    const opening = table();
    opening.director.sweep(2000);
    opening.show({ scene: "booking", minutes: 900 });
    const frames = opening.run(1700);
    expect(frames[0]?.table.light.azimuth).toBeCloseTo(daylight(0).light.azimuth, 6);
    expect(last(frames).table.light.azimuth).toBeCloseTo(daylight(16).light.azimuth, 6);

    const touched = table();
    touched.director.sweep(2000);
    touched.show({ scene: "booking", minutes: 900 });
    touched.run(300);
    touched.director.touch(300);
    expect(last(touched.run(400)).walk).toBeNull();
  });
});

describe("troca de cena", () => {
  it.each([
    ["passo", { scene: "obstacles", minutes: 600 }, 480, false],
    ["voltar", { scene: "obstacles", minutes: 600, direction: "back" }, 360, false],
    ["virada", { scene: "sleep", minutes: 1320 }, 820, true],
    ["virada para o aceite", { scene: "consent", minutes: 420 }, 820, true],
  ] as const)("%s dura o que está nos tokens", (_name, to, duration, wide) => {
    const { run, show } = table();
    show({ scene: "goals", minutes: 480 });
    run(1100);
    show(to);
    const during = run(duration - 20);
    const blades = during.flatMap(({ blade }) => (blade ? [blade.wide] : []));
    expect(new Set(blades)).toEqual(new Set([wide]));
    expect(last(during).arriving).not.toBeNull();
    expect(last(run(60)).arriving).toBeNull();
  });

  it("ir e voltar em menos de um segundo dissolve sem lâmina", () => {
    const { run, show } = table();
    show({ scene: "goals", minutes: 480 });
    run(1100);
    show({ scene: "obstacles", minutes: 600 });
    run(500);
    show({ scene: "goals", minutes: 480, direction: "back" });
    const frames = run(200);
    expect(frames.every(({ blade }) => !blade)).toBe(true);
    expect(last(run(40)).arriving).toBeNull();
  });

  it("desistir no meio faz a lâmina voltar de onde estava", () => {
    const { run, show, held } = table();
    show({ scene: "goals", minutes: 480 });
    run(1100);
    show({ scene: "obstacles", minutes: 600 });
    const forward = last(run(240)).blade?.progress ?? 0;
    show({ scene: "goals", minutes: 480 });
    const back = run(400).map(({ blade }) => blade?.progress ?? 0);
    expect(back[1]).toBeLessThanOrEqual(forward);
    expect(back[1]).toBeGreaterThan(forward - 0.15);
    expect(back.at(-1)).toBe(0);
    expect([...held.values()].filter((path) => path.includes("/goals/")).length).toBeGreaterThanOrEqual(3);
  });

  it("sem a cena nova, a luz se recolhe e espera; quando ela chega, a mesa acende", () => {
    let here = false;
    const { run, show } = table({ arrives: (path) => !path.includes("obstacles") || here });
    show({ scene: "goals", minutes: 480 });
    run(1100);
    show({ scene: "obstacles", minutes: 600 });
    const waiting = last(run(3000));
    expect(waiting.table.power).toBeLessThan(0.05);
    expect(waiting.table.air).toBeGreaterThan(0.2);
    here = true;
    const lit = last(run(900));
    expect(lit.arriving).toBeNull();
    expect(lit.table.power).toBe(1);
  });

  it("cem trocas usam sempre os mesmos lugares da memória", () => {
    const { run, show, held } = table();
    const tour: StageState[] = [
      { scene: "goals", minutes: 480, cells: ["goals-1"] },
      { scene: "birth", minutes: 540 },
      { scene: "booking", minutes: 900 },
      { scene: "sleep", minutes: 1320 },
      { scene: "consent", minutes: 420 },
    ];
    for (let visit = 0; visit < 100; visit += 1) {
      show(tour[visit % tour.length]!, tour[(visit + 1) % tour.length]!);
      run(visit % 3 ? 900 : 120);
    }
    expect([...held.keys()].sort()).toEqual(["amb0", "amb1", "extra", "height0", "height1", "key0", "key1"]);
  });
});

describe("a resposta mexe na mesa", () => {
  it("os objetos entram com a luz em 240 ms, 90 ms entre eles", () => {
    const { run, show } = table();
    show({ scene: "goals", minutes: 480 });
    run(500);
    show({ scene: "goals", minutes: 480, cells: ["goals-1", "goals-2"] });
    const early = last(run(80)).cells.map(({ on }) => on);
    expect(early[0]).toBeGreaterThan(0);
    expect(early[1]).toBe(0);
    expect(last(run(300)).cells.map(({ on }) => on)).toEqual([1, 1]);
  });

  it("ao sair, o que foi respondido fica fixo na cena que está saindo", () => {
    const { run, show, baked } = table();
    show({ scene: "goals", minutes: 480, cells: ["goals-2"] });
    run(1200);
    show({ scene: "obstacles", minutes: 600 });
    run(100);
    expect(baked).toHaveLength(1);
    expect(baked[0]?.map(({ on }) => on)).toEqual([1]);
  });

  it("a vela acende, treme por 4 s e apaga quando a pessoa continua", () => {
    const { run, show } = table();
    show({ scene: "birth", minutes: 540 });
    expect(last(run(1000)).table.glow).toBeGreaterThan(0.8);
    expect(last(run(3600)).table.glow).toBe(1);
    show({ scene: "birth", minutes: 540, play: "blow-out" });
    expect(last(run(200)).table.glow).toBe(0);
  });
});

describe("parar", () => {
  it("quatro segundos depois do último gesto não há quadro a desenhar", () => {
    const { run, show } = table();
    show({ scene: "booking", minutes: 480 });
    run(500);
    show({ scene: "booking", minutes: 1050 });
    expect(run(3500).at(-1)?.moving).toBe(true);
    expect(run(700).at(-1)?.moving).toBe(false);
  });

  it("no abajur a janela não conta: a luz pousa e acaba", () => {
    const { run, show } = table();
    show({ scene: "sleep", minutes: 1320 });
    expect(run(50).at(-1)?.moving).toBe(false);
  });

  it("cena que ainda não foi publicada mostra a pedra vazia, e não a mesa de antes", () => {
    const { run, show, held } = table();
    show({ scene: "booking", minutes: 480 });
    run(100);
    show({ scene: "message", minutes: 1080 });
    const rest = last(run(1500));
    expect(held.get(`amb${rest.table.slot}`)).toBe("scenes/empty/portrait/amb.avif");
  });

  it("com movimento reduzido, a hora nova dissolve no lugar, sem percurso e sem vento", () => {
    const { director, run, show } = table();
    director.calm = true;
    show({ scene: "booking", minutes: 480 });
    run(50);
    show({ scene: "booking", minutes: 1050 });
    const frames = run(300);
    expect(frames.every(({ walk, wind }) => !walk && wind.strength === 0)).toBe(true);
    expect(last(frames).table.light.azimuth).toBeCloseTo(daylight(21).light.azimuth, 6);
    expect(last(frames).moving).toBe(false);
  });

  it("com movimento reduzido, a hora de antes fica na tela até a nova estar inteira", () => {
    let hasArrived = true;
    const { director, run, show } = table({ arrives: (path) => hasArrived || !path.includes("1050") });
    director.calm = true;
    show({ scene: "booking", minutes: 480 });
    run(50);
    hasArrived = false;
    show({ scene: "booking", minutes: 1050 });
    const waiting = run(400);
    expect(waiting.every(({ shown, table: side }) => shown === 0 && side.power > 0)).toBe(true);
    expect(last(waiting).table.light).toEqual(daylight(2).light);
    hasArrived = true;
    const frames = run(300);
    expect(frames.some(({ shown }) => shown > 0 && shown < 1)).toBe(true);
    expect(last(frames).table.light).toEqual(daylight(21).light);
  });

  it("aparelho que desiste do movimento no meio do percurso não volta à hora de partida", () => {
    const { director, run, show } = table();
    show({ scene: "booking", minutes: 480 });
    run(100);
    show({ scene: "booking", minutes: 1050 });
    const before = last(run(500)).table.light.azimuth;
    director.calm = true;
    const frames = run(600);
    for (const { table: side } of frames) expect(side.light.azimuth).toBeLessThanOrEqual(before);
    expect(last(frames)).toMatchObject({ moving: false, table: { light: daylight(21).light } });
  });

  it("com movimento reduzido, a fruta da resposta aparece num quadro só, assim que a imagem chega", () => {
    let hasArrived = false;
    const { director, run, show } = table({ arrives: (path) => hasArrived || !path.includes("full-") });
    director.calm = true;
    show({ scene: "goals", minutes: 480, cells: ["goals-1"] });
    expect(last(run(50)).cells).toEqual([]);
    hasArrived = true;
    const [first] = run(0);
    expect(first?.cells.map(({ on }) => on)).toContain(1);
    expect(first?.moving).toBe(false);
  });
});
