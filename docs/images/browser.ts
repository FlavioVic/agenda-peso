import { fileURLToPath } from "node:url";
import { type Browser, type BrowserContextOptions, chromium, type Page } from "@playwright/test";
import { createServer } from "vite";

/** Uma segunda-feira de manhã, sem feriado por perto. Com a data presa, a mesma agenda aparece em toda captura. */
const NOW = new Date("2027-01-11T08:10:00-03:00");
/** A placa de vídeo é simulada: assim a imagem sai igual em qualquer máquina, ainda que devagar. */
const SOFTWARE_GL = ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"];
const PORT = 5199;
/** Um quadro da tela e um passo do relógio simulado, em milissegundos. */
export const TICK = 16;

export const DESKTOP: BrowserContextOptions = { viewport: { width: 1440, height: 900 } };
export const PHONE: BrowserContextOptions = {
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
};

export interface Studio {
  open(path: string, device: BrowserContextOptions): Promise<Page>;
  close(): Promise<void>;
}

/** A demonstração no ar e um navegador para olhar para ela. */
export async function openStudio(): Promise<Studio> {
  const root = fileURLToPath(new URL("../../demo", import.meta.url));
  const server = await createServer({ root, logLevel: "error", server: { port: PORT, hmr: false } });
  await server.listen();
  const browser: Browser = await chromium.launch({ args: SOFTWARE_GL });
  return {
    async open(path, device) {
      const context = await browser.newContext({ ...device, locale: "pt-BR", timezoneId: "America/Sao_Paulo" });
      // A volta do sol na primeira visita não interessa aqui.
      await context.addInitScript(() => localStorage.setItem("agenda-peso:sol", "1"));
      const page = await context.newPage();
      page.on("pageerror", (error) => console.error(error.message));
      await page.clock.install({ time: NOW });
      // Sem isto o relógio simulado continua andando sozinho, e a filmagem perde quadros.
      await page.clock.pauseAt(NOW);
      await go(page, path);
      return page;
    },
    async close() {
      await browser.close();
      await server.close();
    },
  };
}

export async function go(page: Page, path: string): Promise<void> {
  await page.goto(`http://127.0.0.1:${PORT}/?stage=full#${path}`);
  const title = page.getByRole("heading", { level: 1 }).first();
  for (let tries = 0; !(await title.isVisible()); tries += 1) {
    if (tries > 300) throw new Error(`${path} não abriu.`);
    await advance(page, 100);
    await page.waitForTimeout(100);
  }
  await settle(page);
}

/** Anda no tempo do produto: o relógio dos scripts e as transições do CSS, que ele não alcança. */
export async function advance(page: Page, milliseconds: number): Promise<void> {
  await page.clock.runFor(milliseconds);
  await page.evaluate((step) => {
    for (const animation of document.getAnimations()) {
      const end = Number(animation.effect?.getComputedTiming().endTime ?? 0);
      const time = Number(animation.currentTime ?? 0) + step;
      if (time >= end) animation.finish();
      else {
        animation.pause();
        animation.currentTime = time;
      }
    }
  }, milliseconds);
}

/** Espera o que vem da rede no tempo de verdade e deixa o resto terminar de se mexer. */
export async function settle(page: Page): Promise<void> {
  for (let round = 0; round < 3; round += 1) {
    await page.waitForLoadState("networkidle");
    for (let elapsed = 0; elapsed < 1200; elapsed += 100) await advance(page, 100);
    await page.waitForTimeout(250);
  }
}
