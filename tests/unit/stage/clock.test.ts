import { describe, expect, it } from "vitest";

import { StageClock } from "@/features/stage/clock";
import { Pace } from "@/features/stage/pace";

function setUp() {
  let real = 0;
  const clock = new StageClock(() => real);
  return { clock, wait: (milliseconds: number) => void (real += milliseconds) };
}

describe("StageClock", () => {
  it("um tranco sozinho não come a animação", () => {
    const { clock, wait } = setUp();
    clock.tick();
    wait(16);
    clock.tick();
    wait(700);
    clock.tick();
    expect(clock.now()).toBe(32);
  });

  it("aparelho que atrasa sempre vê o tempo passar de verdade", () => {
    const { clock, wait } = setUp();
    clock.tick();
    for (let frame = 0; frame < 10; frame += 1) {
      wait(150);
      clock.tick();
    }
    expect(clock.now()).toBe(16 + 9 * 150);
  });

  it("para e anda à mão", () => {
    const { clock, wait } = setUp();
    clock.speed = 0;
    wait(500);
    expect(clock.now()).toBe(0);
    clock.advance(80);
    expect(clock.now()).toBe(80);
    clock.speed = 0.1;
    wait(100);
    expect(clock.now()).toBe(90);
  });
});

describe("Pace", () => {
  it("só chama de lento quem passa de 24 ms na média de trinta quadros", () => {
    const pace = new Pace();
    const frames = (gap: number, count: number) => Array.from({ length: count }, () => pace.isSlow(gap)).some(Boolean);
    expect(frames(17, 90)).toBe(false);
    expect(frames(40, 18)).toBe(false);
    expect(frames(40, 1)).toBe(true);
  });

  it("a 110 ms por quadro desiste antes de um segundo, e não perdoa nem condena por um tranco só", () => {
    const pace = new Pace();
    const frames = (gap: number, count: number) => Array.from({ length: count }, () => pace.isSlow(gap)).some(Boolean);
    expect(frames(110, 8)).toBe(true);
    expect(frames(800, 1)).toBe(false);
    expect(frames(17, 29)).toBe(false);
  });
});
