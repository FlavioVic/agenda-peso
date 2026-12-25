import { writeFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import sharp from "sharp";
import { advance, settle, TICK } from "./browser";
import { animate, type Still } from "./webp";

const FRAME = 2 * TICK;
const SIZE = { width: 1200, height: 750 };
const MAX_BYTES = 4 * 1024 * 1024;

export interface Gesture {
  /** O nome da hora, como está na tela. */
  hour: string;
  /** Quanto tempo a câmera fica depois do toque, em milissegundos. */
  lasts: number;
}

interface Shot {
  picture: Buffer;
  milliseconds: number;
}

/** Filma quadro a quadro, com o tempo parado entre um e outro: máquina lenta demora mais, mas não treme. */
export async function filmHours(page: Page, gestures: readonly Gesture[], target: string): Promise<string> {
  // O clique do Playwright rola a página para centralizar o alvo, e o filme daria um pulo.
  const pick = (hour: string) => page.getByRole("radio", { name: hour, exact: true }).dispatchEvent("click");

  // Uma volta antes, para todas as horas já estarem na memória. Ela termina onde o filme começa.
  for (const { hour } of gestures) {
    await pick(hour);
    await settle(page);
  }

  const shots: Shot[] = [];
  let seen: Buffer = Buffer.alloc(0);
  for (const { hour, lasts } of gestures) {
    await pick(hour);
    for (let elapsed = 0; elapsed < lasts; elapsed += FRAME) {
      await advance(page, TICK);
      await advance(page, TICK);
      const screen = await page.screenshot();
      if (seen.equals(screen)) shots.at(-1)!.milliseconds += FRAME;
      else {
        const picture = await sharp(screen).resize(SIZE).removeAlpha().png({ compressionLevel: 1 }).toBuffer();
        shots.push({ picture, milliseconds: FRAME });
      }
      seen = screen;
    }
  }
  const { film, quality } = await compress(shots);
  await writeFile(target, film);
  return `${shots.length} quadros, qualidade ${quality}`;
}

/** Filmar leva minutos, e comprimir, segundos: baixa a qualidade até caber em vez de filmar de novo. */
async function compress(shots: readonly Shot[]): Promise<{ film: Buffer; quality: number }> {
  for (const quality of [50, 44, 38, 32, 26]) {
    const stills: Still[] = [];
    for (const { picture, milliseconds } of shots) {
      const file = await sharp(picture).webp({ quality, effort: 6, smartSubsample: true }).toBuffer();
      stills.push({ file, milliseconds });
    }
    const film = animate(stills, SIZE);
    if (film.length <= MAX_BYTES) return { film, quality };
  }
  throw new Error(`O filme não coube em ${MAX_BYTES} bytes.`);
}
