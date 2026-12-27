import type { Page } from "@playwright/test";
import { accepts, choosesTime, saysWho } from "../support/patient-steps";
import { reads } from "../support/reading";
import { expect, test } from "../support/test";

test.use({ contextOptions: { reducedMotion: "no-preference" }, launchOptions: { args: [] } });

declare global {
  interface Window {
    drawing: { contexts: number; frames: number };
  }
}

/** Conta quantas mesas o navegador precisou montar e quantos quadros desenhou, sem mexer em nenhuma. */
function countDrawing() {
  const counted = (window.drawing = { contexts: 0, frames: 0 });
  const { getContext } = HTMLCanvasElement.prototype;
  const known = new WeakSet<HTMLCanvasElement>();
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...asked: unknown[]) {
    if (asked[0] === "webgl2" && !known.has(this)) counted.contexts += 1;
    known.add(this);
    return Reflect.apply(getContext, this, asked);
  } as typeof getContext;
  const { drawArrays } = WebGL2RenderingContext.prototype;
  WebGL2RenderingContext.prototype.drawArrays = function (...asked) {
    counted.frames += 1;
    drawArrays.apply(this, asked);
  };
}

const contexts = (page: Page) => page.evaluate(() => window.drawing.contexts);
const framesInHalfASecond = (page: Page) =>
  page.evaluate(async () => {
    const before = window.drawing.frames;
    await new Promise((later) => setTimeout(later, 500));
    return window.drawing.frames - before;
  });

test("uma mesa só, da agenda à primeira pergunta, e ela descansa quando nada muda", async ({ page, context }) => {
  test.slow();
  await context.addInitScript(countDrawing);
  await choosesTime(page, { day: "Quinta, 12 de setembro", time: "17h" });
  await saysWho(page, "Clara Monteiro", "11955554444");
  await reads(page, /Está marcado/);
  await page.getByRole("link", { name: "Responder agora" }).click();
  await accepts(page);
  await reads(page, "O que você quer alcançar?");

  expect(await contexts(page)).toBe(1);
  await expect.poll(() => framesInHalfASecond(page), { timeout: 20_000 }).toBe(0);
  await expect(page.getByRole("button", { name: /pausar|movimento/i })).toHaveCount(0);
});
