import { expect, type Page } from "@playwright/test";

/** O produto ignora por 500 ms o segundo toque de um toque duplo. */
const READING = 600;

/** A tela chegou, e a pessoa leu o título antes de tocar em alguma coisa. O relógio do navegador é que anda. */
export async function reads(page: Page, title: string | RegExp) {
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
  // O produto conta o tempo a partir do quadro em que a tela aparece.
  await page.evaluate(() => new Promise((next) => requestAnimationFrame(() => requestAnimationFrame(next))));
  await page.clock.runFor(READING);
}
