import { describe, expect, it } from "vitest";

import { openingTime, settle, Tween, Walk, Wind } from "@/features/stage/motion";

const FRAME = 1000 / 60;
const everyFrame = (from: number, to: number) =>
  Array.from({ length: Math.floor((to - from) / FRAME) + 1 }, (_, index) => from + index * FRAME);

describe("o sol andando", () => {
  it("vai das 8h às 17h30 em até 1,1 s, sem voltar nem passar do ponto", () => {
    const walk = new Walk(2);
    walk.to(21, 0);
    const path = everyFrame(0, 1100).map((now) => walk.at(now));
    expect(walk.done(1100)).toBe(true);
    expect(walk.at(1100)).toBe(21);
    for (const [index, place] of path.entries()) {
      expect(place).toBeGreaterThanOrEqual(path[index - 1] ?? 2);
      expect(place).toBeLessThanOrEqual(21);
    }
  });

  it("muda de destino no meio sem salto de lugar nem de velocidade", () => {
    const walk = new Walk(2);
    walk.to(21, 0);
    for (const [now, target] of [
      [400, 4],
      [520, 18],
      [700, 0],
    ] as const) {
      const before = { at: walk.at(now), speed: walk.speed(now) };
      walk.to(target, now);
      expect(walk.at(now)).toBeCloseTo(before.at, 6);
      expect(walk.speed(now)).toBeCloseTo(before.speed, 6);
      expect(walk.at(now + 1) - walk.at(now)).toBeCloseTo(before.speed, 2);
    }
  });

  it("com a seta segurada nunca passa de 9 h de sol por segundo", () => {
    const walk = new Walk(0);
    for (let press = 1; press <= 22; press += 1) walk.to(press, press * 33);
    const speeds = everyFrame(200, 4000).map((now) => Math.abs(walk.speed(now)) * 1000 * 0.5);
    expect(Math.max(...speeds)).toBeLessThanOrEqual(9.05);
    expect(walk.at(4000)).toBe(22);
  });

  it("voltando pelo mesmo caminho, anda na metade do teto e ainda chega", () => {
    const walk = new Walk(2);
    walk.to(21, 0);
    walk.to(2, 500);
    const speeds = everyFrame(500, 4000).map((now) => walk.speed(now) * 1000 * 0.5);
    expect(Math.min(...speeds)).toBeGreaterThanOrEqual(-4.55);
    expect(walk.at(4000)).toBe(2);
  });

  it("abre o dia em até 1,6 s, mesmo terminando no abajur", () => {
    expect(openingTime(4)).toBeLessThan(openingTime(20));
    expect(openingTime(27)).toBeLessThanOrEqual(1600);
  });
});

describe("Tween", () => {
  it("sai de onde está quando o destino muda", () => {
    const tween = new Tween(0);
    tween.to(1, 0, 240);
    const middle = tween.at(120);
    tween.to(0, 120, 240);
    expect(tween.at(120)).toBeCloseTo(middle, 6);
    expect(tween.at(360)).toBe(0);
  });
});

describe("o latão pousando", () => {
  it("passa um pouco do lugar uma vez e assenta", () => {
    const path = everyFrame(0, 1000).map((now) => settle(now / 1000));
    expect(path[0]).toBe(0);
    expect(settle(1)).toBe(1);
    expect(Math.max(...path)).toBeGreaterThan(1.05);
    expect(Math.max(...path)).toBeLessThan(1.12);
  });
});

describe("o vento", () => {
  it("só bate quando a pessoa faz algo e morre em 4 s", () => {
    const wind = new Wind();
    expect(wind.strength(0)).toBe(0);
    wind.blow(1000);
    expect(wind.strength(1500)).toBeGreaterThan(0.9);
    expect(wind.strength(5000)).toBe(0);
    expect(wind.done(5000)).toBe(true);
  });

  it("uma rajada nova não faz as folhas pularem", () => {
    const wind = new Wind();
    wind.blow(0);
    const before = wind.strength(2000);
    wind.blow(2000);
    expect(wind.strength(2000)).toBeCloseTo(before, 6);
    expect(wind.clock(2000)).toBe(2);
    expect(wind.done(6000)).toBe(true);
  });
});
