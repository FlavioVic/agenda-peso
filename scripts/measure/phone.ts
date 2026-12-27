import type { Browser, CDPSession, Page } from "@playwright/test";
import { probe, type Seen } from "./probe";

/** Celular de entrada: tela de 360 x 800 com dois pontos por ponto, processador quatro vezes mais lento e 4G. */
const PHONE = { viewport: { width: 360, height: 800 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true };
const SLOWER = 4;
const [MEGABITS, LATENCY] = [9, 170];
const BYTES = (MEGABITS * 1_000_000) / 8;

export type Kind = "código" | "estilo" | "fonte" | "cena" | "página";
export type Weight = Record<Kind, number>;

const kindOf = (type: string, url: string): Kind => {
  if (url.includes("/scenes/")) return "cena";
  return type === "Script" ? "código" : type === "Stylesheet" ? "estilo" : type === "Font" ? "fonte" : "página";
};

export interface Phone {
  page: Page;
  chrome: CDPSession;
  /** Tudo o que veio pela rede até agora, comprimido como veio. */
  weight: Weight;
  seen: () => Promise<Seen>;
  close: () => Promise<void>;
}

/** Um celular novo, sem nada guardado. */
export async function openPhone(browser: Browser, { isCalm = false, isDrawing = true } = {}): Promise<Phone> {
  const context = await browser.newContext({
    ...PHONE,
    locale: "pt-BR",
    timezoneId: "America/Sao_Paulo",
    reducedMotion: isCalm ? "reduce" : "no-preference",
  });
  // O tsx marca as funções com `__name`, que só existe do lado de cá.
  await context.addInitScript({ content: `globalThis.__name = (named) => named; (${probe.toString()})(${isDrawing})` });
  const page = await context.newPage();
  page.setDefaultTimeout(30_000);
  const chrome = await context.newCDPSession(page);
  await chrome.send("Network.enable");
  await chrome.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: LATENCY,
    downloadThroughput: BYTES,
    uploadThroughput: BYTES,
  });
  await chrome.send("Emulation.setCPUThrottlingRate", { rate: SLOWER });

  const weight: Weight = { código: 0, estilo: 0, fonte: 0, cena: 0, página: 0 };
  const kinds = new Map<string, Kind>();
  chrome.on("Network.responseReceived", ({ requestId, type, response }) =>
    kinds.set(requestId, kindOf(type, response.url)),
  );
  chrome.on("Network.loadingFinished", ({ requestId, encodedDataLength }) => {
    weight[kinds.get(requestId) ?? "página"] += encodedDataLength;
  });
  return { page, chrome, weight, seen: () => page.evaluate(() => window.seen), close: () => context.close() };
}
