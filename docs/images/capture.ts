/**
 * Refaz as imagens da documentação a partir do produto rodando:
 *
 *   npx tsx docs/images/capture.ts                  todas
 *   npx tsx docs/images/capture.ts sol celular      só estas
 *
 * Precisa do Chromium do Playwright: npx playwright install chromium
 */
import { stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import type { Page } from "@playwright/test";
import sharp from "sharp";
import { DESKTOP, openStudio, PHONE, settle, type Studio } from "./browser";
import { filmHours } from "./film";
import { sceneLayers } from "./layers";
import { answerUntilLunch, answerUntilMedication, book, chooseTime, tap } from "./walk";

const fileOf = (name: string) => fileURLToPath(new URL(`./${name}.webp`, import.meta.url));

async function report(name: string, note = ""): Promise<void> {
  const { size } = await stat(fileOf(name));
  console.log(`${name}.webp  ${Math.round(size / 1024)} KB  ${note}`);
}

async function shoot(page: Page, name: string): Promise<void> {
  await settle(page);
  await sharp(await page.screenshot())
    .webp({ quality: 82, smartSubsample: true })
    .toFile(fileOf(name));
  await report(name);
}

const DAY = "Quinta, 14 de janeiro";

const JOBS: Record<string, (studio: Studio) => Promise<void>> = {
  async sol(studio) {
    const page = await studio.open("/marcar", DESKTOP);
    await tap(page, "radio", DAY);
    // A última hora é a do começo: o filme emenda.
    const gestures = ["13h", "17h30", "19h", "8h"].map((hour) => ({ hour, lasts: 1600 }));
    await report("sol", await filmHours(page, gestures, fileOf("sol")));
  },

  async celular(studio) {
    const page = await studio.open("/marcar", PHONE);
    await chooseTime(page, DAY, "9h30");
    await shoot(page, "celular-marcar");
    await book(page);
    await answerUntilMedication(page);
    await shoot(page, "celular-remedio");
    await answerUntilLunch(page);
    await shoot(page, "celular-almoco");
  },

  async computador(studio) {
    await shoot(await studio.open("/painel", DESKTOP), "computador-hoje");
  },

  async camadas() {
    for (const name of await sceneLayers(fileOf)) await report(name);
  },
};

const asked = process.argv.slice(2);
const unknown = asked.filter((name) => !(name in JOBS));
if (unknown.length > 0) {
  console.error(`Não conheço: ${unknown.join(", ")}. Há: ${Object.keys(JOBS).join(", ")}.`);
  process.exit(1);
}

const studio = await openStudio();
try {
  for (const name of asked.length > 0 ? asked : Object.keys(JOBS)) await JOBS[name]!(studio);
} finally {
  await studio.close();
}
