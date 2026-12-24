import { describe, expect, test } from "vitest";
import type { Clock, RateLimiter } from "@/application/ports";
import { uuid } from "./samples";

export type OpenRateLimiter = (clock: Clock) => Promise<RateLimiter>;

const START = Date.parse("2027-03-15T10:00:00.000Z");
const limit = { max: 3, windowSeconds: 900 };

function movableClock() {
  let time = START;
  return { now: () => new Date(time).toISOString(), advance: (seconds: number) => void (time += seconds * 1000) };
}

export function describeRateLimiter(name: string, open: OpenRateLimiter) {
  describe(`limite de tentativas: ${name}`, () => {
    test("deixa passar até o teto e diz quando volta, sem empurrar a volta a cada recusa", async () => {
      const clock = movableClock();
      const limiter = await open(clock);
      const key = uuid();
      expect(await limiter.hit(key, limit)).toEqual({ allowed: true });
      clock.advance(60);
      await limiter.hit(key, limit);
      await limiter.hit(key, limit);
      const refused = { allowed: false, retryAt: "2027-03-15T10:15:00.000Z" };
      expect(await limiter.hit(key, limit)).toEqual(refused);
      clock.advance(839);
      expect(await limiter.hit(key, limit)).toEqual(refused);
      clock.advance(1);
      expect(await limiter.hit(key, limit)).toEqual({ allowed: true });
    });

    test("olhar não conta, e cada chave tem a sua conta", async () => {
      const limiter = await open(movableClock());
      const [key, other] = [uuid(), uuid()];
      for (let look = 0; look < 5; look += 1) expect((await limiter.check(key, limit)).allowed).toBe(true);
      for (let hit = 0; hit < 3; hit += 1) await limiter.hit(key, limit);
      expect((await limiter.check(key, limit)).allowed).toBe(false);
      expect((await limiter.check(other, limit)).allowed).toBe(true);
    });

    test("devolver a tentativa certa faz só os erros contarem", async () => {
      const limiter = await open(movableClock());
      const key = uuid();
      await limiter.release(key);
      for (let round = 0; round < 6; round += 1) {
        expect((await limiter.hit(key, limit)).allowed).toBe(true);
        await limiter.release(key);
      }
      for (let hit = 0; hit < 3; hit += 1) expect((await limiter.hit(key, limit)).allowed).toBe(true);
      expect((await limiter.hit(key, limit)).allowed).toBe(false);
    });

    test("tentativas juntas nunca contam como uma", async () => {
      const limiter = await open(movableClock());
      const key = uuid();
      const decisions = await Promise.all(Array.from({ length: 10 }, () => limiter.hit(key, limit)));
      expect(decisions.filter(({ allowed }) => allowed)).toHaveLength(3);
    });
  });
}
