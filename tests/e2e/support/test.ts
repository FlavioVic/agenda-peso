import { type BrowserContext, type BrowserContextOptions, expect, type Page, test as base } from "@playwright/test";
import type { Instant } from "@/domain/scheduling/types";
import { type Clinic, openClinic } from "./clinic";

interface Story {
  /** Vazio e às 9h de segunda no começo de cada história. */
  clinic: Clinic;
  /** Outro navegador, sem nada guardado: outro celular da mesma pessoa, ou o computador do consultório. */
  anotherDevice: (kind?: BrowserContextOptions) => Promise<Page>;
  /** Leva o servidor e todos os navegadores abertos até a hora pedida. */
  travelTo: (moment: Instant) => Promise<void>;
}

/** Sem internet, o Safari deste teste recusa até abrir uma foto que já chegou, e conta isso como erro. A tela tenta de novo sozinha. */
const SAFARI_OFFLINE = /^\W*(Error: )?Cannot load blob:/;

interface Devices {
  contexts: BrowserContext[];
  add: (context: BrowserContext, now: Instant) => Promise<void>;
}

export const test = base.extend<Story & { devices: Devices }, { ownClinic: Clinic }>({
  ownClinic: [
    async ({}, provide, { parallelIndex }) => {
      const clinic = await openClinic(parallelIndex);
      await provide(clinic);
      await clinic.close();
    },
    { scope: "worker" },
  ],
  clinic: async ({ ownClinic }, provide) => {
    await ownClinic.startOver();
    await provide(ownClinic);
  },
  baseURL: ({ clinic }, provide) => provide(clinic.url),

  /** Todos os navegadores da história. Nenhum pode ter quebrado por dentro, mesmo que a tela disfarce. */
  devices: async ({}, provide) => {
    const crashes: string[] = [];
    const contexts: BrowserContext[] = [];
    const add = async (context: BrowserContext, now: Instant) => {
      context.on("weberror", (crash) => {
        const error = String(crash.error());
        if (!SAFARI_OFFLINE.test(error)) crashes.push(error);
      });
      await context.clock.install({ time: now });
      contexts.push(context);
    };
    await provide({ contexts, add });
    expect(crashes, "erro que ninguém tratou no navegador").toEqual([]);
  },
  context: async ({ context, clinic, devices }, provide) => {
    await devices.add(context, clinic.now());
    await provide(context);
  },
  anotherDevice: async ({ browser, contextOptions, clinic, devices }, provide) => {
    const opened: BrowserContext[] = [];
    await provide(async (kind) => {
      const context = await browser.newContext({ ...contextOptions, ...kind });
      await devices.add(context, clinic.now());
      opened.push(context);
      return context.newPage();
    });
    await Promise.all(opened.map((context) => context.close()));
  },
  travelTo: async ({ clinic, devices }, provide) => {
    await provide(async (moment) => {
      await clinic.travelTo(moment);
      await Promise.all(devices.contexts.map((context) => context.clock.setSystemTime(moment)));
    });
  },
});

export { expect } from "@playwright/test";
