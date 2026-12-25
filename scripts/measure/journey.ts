import type { Page } from "@playwright/test";
import type { Phone } from "./phone";

/** O produto ignora por meio segundo o segundo toque de um toque duplo. */
const READING = 700;

export const settles = async (page: Page) => {
  await page.waitForTimeout(READING);
  await page.locator("[data-stage=ready]").waitFor({ state: "attached" });
};

const title = async (page: Page) => (await page.getByRole("heading", { level: 1 }).innerText()).replace(/\s+/g, " ");
const check = (page: Page, role: "radio" | "checkbox", name: string) =>
  page.getByRole(role, { name, exact: true }).check();

/** Só o que não dá para pular, e o que põe objeto na mesa. */
async function answer(page: Page): Promise<void> {
  const asked = await title(page);
  if (/alcançar/.test(asked))
    for (const goal of ["Comer melhor", "Ganhar músculo"]) await check(page, "checkbox", goal);
  if (/nasceu/.test(asked)) {
    for (const [field, value] of Object.entries({ Dia: "12", Mês: "3", Ano: "1990" }))
      await page.getByLabel(field, { exact: true }).fill(value);
    await check(page, "radio", "Masculino");
  }
  if (/remédio/.test(asked)) await check(page, "radio", "Sim");
  if (/faz mal/.test(asked)) await check(page, "radio", "Não");
}

/** `part` do dia, de 0, a primeira hora livre, a 1, a última. */
export async function chooseHour(page: Page, part: number): Promise<void> {
  const free = page.getByRole("radio", { name: /^\d+h(\d\d)?$/, disabled: false });
  await free.nth(Math.round(part * ((await free.count()) - 1))).tap();
}

/** O mesmo número só pode ter algumas consultas em aberto, e cada medição marca uma. */
const newPhone = () => `119${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;

export interface Stop {
  title: string;
  /** Do toque em "Continuar" até a tela responder, e só a parte do nosso código. */
  shown: number;
  ours: number;
  sceneKB: number;
  heapMB: number;
  textureMB: number;
}

/** De marcar até o fim da anamnese, parando em cada tela. */
export async function walkThrough(phone: Phone): Promise<Stop[]> {
  const { page, chrome, weight, seen } = phone;
  const stops: Stop[] = [];
  let [scenes, taps] = [weight.cena, 0];
  const stop = async () => {
    await settles(page);
    await chrome.send("HeapProfiler.collectGarbage");
    const { usedSize } = await chrome.send("Runtime.getHeapUsage");
    const now = await seen();
    const latest = Object.values(now.taps);
    stops.push({
      title: await title(page),
      shown: Math.max(0, ...latest.slice(taps).map(({ shown }) => shown)),
      ours: Math.max(0, ...latest.slice(taps).map(({ ours }) => ours)),
      sceneKB: (weight.cena - scenes) / 1024,
      heapMB: usedSize / 2 ** 20,
      textureMB: now.textureBytes / 2 ** 20,
    });
    scenes = weight.cena;
  };
  /** Conta só o toque que leva adiante, não os que responderam a pergunta. */
  const goOn = async (role: "button" | "link", name: RegExp) => {
    taps = Object.keys((await seen()).taps).length;
    const before = await page.locator("h1").innerText();
    await page.getByRole(role, { name }).first().tap();
    await page.waitForFunction((old) => document.querySelector("h1")?.innerText !== old, before);
    await stop();
  };

  await stop();
  await chooseHour(page, 0.5);
  await goOn("button", /^Continuar$/);
  await page.getByLabel("Nome de quem vai se consultar").fill("Clara Monteiro");
  await page.getByLabel("WhatsApp para os avisos").fill(newPhone());
  await page.getByRole("button", { name: /^Marcar/ }).tap();
  await page.getByRole("link", { name: "Responder agora" }).waitFor();
  await stop();
  await goOn("link", /^Responder agora$/);
  await goOn("button", /^Aceito$/);
  while (!/^Pronto/.test(await title(page))) {
    await answer(page);
    await goOn("button", /^(Continuar|Falar na consulta|Mandar para \w+)$/);
  }
  return stops;
}
