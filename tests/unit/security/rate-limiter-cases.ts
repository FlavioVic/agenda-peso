import { beforeEach, describe, expect, it } from "vitest";
import type { Clock, RateLimiter } from "@/application/ports";

const limit = { max: 5, windowSeconds: 900 };
const start = Date.parse("2027-03-15T10:00:00.000Z");

/** Os mesmos casos para a memória e para o Postgres: os dois têm que contar igual. */
export function describeRateLimiter(name: string, create: (clock: Clock) => Promise<RateLimiter>) {
  describe(`limite de tentativas: ${name}`, () => {
    let limiter: RateLimiter;
    let elapsed: number;
    const at = (seconds: number) => new Date(start + seconds * 1000).toISOString();
    const hits = async (times: number, key = "a") => {
      for (let time = 0; time < times; time++) expect(await limiter.hit(key, limit)).toEqual({ allowed: true });
    };

    beforeEach(async () => {
      elapsed = 0;
      limiter = await create({ now: () => at(elapsed) });
    });

    it("deixa passar até o máximo e diz quando abre de novo", async () => {
      await hits(5);
      elapsed = 60;
      expect(await limiter.hit("a", limit)).toEqual({ allowed: false, retryAt: at(900) });
      expect(await limiter.check("a", limit)).toEqual({ allowed: false, retryAt: at(900) });
    });

    it("abre no instante em que a janela vira, e não antes", async () => {
      await hits(5);
      elapsed = 899.999;
      expect((await limiter.hit("a", limit)).allowed).toBe(false);
      elapsed = 900;
      expect(await limiter.check("a", limit)).toEqual({ allowed: true });
      await hits(5);
      expect(await limiter.hit("a", limit)).toEqual({ allowed: false, retryAt: at(1800) });
    });

    it("não mistura chaves", async () => {
      await hits(5);
      await hits(5, "b");
    });

    it("olhar não conta", async () => {
      for (let time = 0; time < 20; time++) expect(await limiter.check("a", limit)).toEqual({ allowed: true });
      await hits(5);
    });

    it("tentativa que deu certo não ocupa lugar", async () => {
      for (let time = 0; time < 20; time++) {
        await hits(1);
        await limiter.release("a");
      }
      await hits(5);
    });

    it("recusa não soma: devolver uma libera uma, por mais que tenham insistido", async () => {
      await hits(5);
      for (let time = 0; time < 10; time++) expect((await limiter.hit("a", limit)).allowed).toBe(false);
      await limiter.release("a");
      await hits(1);
      expect((await limiter.hit("a", limit)).allowed).toBe(false);
    });

    it("devolver sem ter contado não dá crédito", async () => {
      await limiter.release("a");
      await hits(1);
      await limiter.release("a");
      await limiter.release("a");
      await hits(5);
      expect((await limiter.hit("a", limit)).allowed).toBe(false);
    });

    it("devolver depois que a janela virou não mexe na janela nova", async () => {
      await hits(5);
      elapsed = 900;
      await limiter.release("a");
      await hits(5);
      expect((await limiter.hit("a", limit)).allowed).toBe(false);
    });

    it("50 tentativas ao mesmo tempo: passam 5", async () => {
      const decisions = await Promise.all(Array.from({ length: 50 }, () => limiter.hit("a", limit)));
      expect(decisions.filter(({ allowed }) => allowed)).toHaveLength(5);
    });
  });
}
