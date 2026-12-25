import { describe, expect, it, vi } from "vitest";
import { last, table } from "./table";

vi.mock("@/features/stage/manifest.generated", () => import("./manifest"));

describe("a cena que não veio", () => {
  it("cena que ainda não foi publicada mostra a pedra vazia, e não a mesa de antes", () => {
    const { run, show, held } = table();
    show({ scene: "booking", minutes: 480 });
    run(100);
    show({ scene: "message", minutes: 1080 });
    const rest = last(run(1500));
    expect(held.get(`amb${rest.table.slot}`)).toBe("scenes/empty/portrait/amb.avif");
  });

  it.each([
    ["com movimento", false],
    ["sem movimento", true],
  ])("%s, a mesa de antes dá lugar à pedra vazia sem escurecer, e a pedra à cena quando ela chega", (_name, calm) => {
    let here = false;
    const { director, run, show, held } = table({ arrives: (path) => !path.includes("obstacles") || here });
    director.calm = calm;
    show({ scene: "goals", minutes: 480 });
    run(1100);
    show({ scene: "obstacles", minutes: 600 });
    const frames = run(500);
    for (const { table: side, arriving } of frames) {
      expect([side.power, side.air, arriving?.power ?? 1]).toEqual([1, 1, 1]);
    }
    const waiting = last(frames);
    expect(waiting.arriving).toBeNull();
    expect(held.get(`amb${waiting.table.slot}`)).toBe("scenes/empty/portrait/amb.avif");
    here = true;
    const lit = run(300);
    expect(lit.every(({ blade }) => !blade)).toBe(true);
    expect(held.get(`amb${last(lit).table.slot}`)).toBe("scenes/obstacles/portrait/amb.avif");
  });

  it("no mesmo quadro em que a pedra pousa, a cena que falta é pedida: pode não haver outro quadro", () => {
    const { director, run, show, held } = table({ arrives: (path) => !path.includes("obstacles") });
    director.calm = true;
    show({ scene: "goals", minutes: 480 });
    run(50);
    show({ scene: "obstacles", minutes: 600 });
    let frame = last(run(0));
    while (frame.moving) frame = last(run(16));
    expect([...held.values()]).toContain("scenes/obstacles/portrait/amb.avif");
  });

  it("se nem a pedra vazia vier, a cena certa ainda entra quando a rede volta", () => {
    let here = false;
    const lost = (path: string) => !here && !path.includes("goals");
    const { run, show, held } = table({ arrives: (path) => !lost(path), fails: lost });
    show({ scene: "goals", minutes: 480 });
    run(1100);
    show({ scene: "obstacles", minutes: 600 });
    run(5000);
    here = true;
    const rest = last(run(4000));
    expect(rest).toMatchObject({ arriving: null, table: { power: 1 } });
    expect(held.get(`amb${rest.table.slot}`)).toBe("scenes/obstacles/portrait/amb.avif");
  });

  it("a pedra vazia é pedida na hora que ela tem, e não na da cena que faltou", () => {
    const asked = new Set<string>();
    const arrives = (path: string) => {
      asked.add(path);
      return !path.includes("obstacles");
    };
    const { run, show } = table({ arrives });
    show({ scene: "goals", minutes: 480 });
    run(1100);
    show({ scene: "obstacles", minutes: 600 });
    run(2000);
    const keys = [...asked].filter((path) => path.includes("empty") && path.includes("key-"));
    expect(new Set(keys)).toEqual(new Set(["scenes/empty/portrait/key-1020.avif"]));
  });

  it("sem rede para a primeira cena, abre na pedra vazia, e troca quando a cena chega", () => {
    let here = false;
    const { run, show, held } = table({
      arrives: (path) => !path.includes("obstacles") || here,
      fails: (path) => path.includes("obstacles") && !here,
    });
    show({ scene: "obstacles", minutes: 600 });
    expect(held.get(`amb${last(run(100)).table.slot}`)).toBe("scenes/empty/portrait/amb.avif");
    here = true;
    expect(held.get(`amb${last(run(400)).table.slot}`)).toBe("scenes/obstacles/portrait/amb.avif");
  });
});

describe("a vela", () => {
  it("a vela acende, treme por 4 s e apaga quando a pessoa continua", () => {
    const { run, show } = table();
    show({ scene: "goals", minutes: 480 });
    run(1100);
    show({ scene: "birth", minutes: 540 });
    const arriving = run(500);
    expect(arriving.every(({ arriving: side }) => !side || side.glow === 0)).toBe(true);
    expect(last(run(1000)).table.glow).toBeGreaterThan(0.8);
    expect(last(run(3600)).table.glow).toBe(1);
    show({ scene: "birth", minutes: 540, play: "blow-out" });
    expect(last(run(200)).table.glow).toBe(0);
    show({ scene: "birth", minutes: 540 });
    expect(last(run(4500)).table.glow).toBe(1);
  });

  it("quem abre direto na vela já a encontra acesa, como no pôster, e apagada se a data já foi escrita", () => {
    const lit = table();
    lit.show({ scene: "birth", minutes: 540 });
    expect(lit.run(50)[0]?.table.glow).toBe(1);
    const out = table();
    out.show({ scene: "birth", minutes: 540, play: "blow-out" });
    expect(last(out.run(600)).table.glow).toBe(0);
  });

  it("sem movimento, a vela apaga de um quadro para o outro", () => {
    const { director, run, show } = table();
    director.calm = true;
    show({ scene: "birth", minutes: 540 });
    expect(last(run(50)).table.glow).toBe(1);
    show({ scene: "birth", minutes: 540, play: "blow-out" });
    expect(run(0)[0]).toMatchObject({ moving: false, table: { glow: 0 } });
  });
});
