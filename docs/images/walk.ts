import type { Page } from "@playwright/test";
import { advance } from "./browser";

type Role = "button" | "checkbox" | "link" | "radio";

/** Um toque que não rola a página: o clique do Playwright centraliza o alvo, e a imagem sairia torta. */
export async function tap(page: Page, role: Role, name: string | RegExp): Promise<void> {
  const exact = typeof name === "string";
  await page.getByRole(role, { name, exact }).first().dispatchEvent("click");
  await breathe(page);
}

/** O que a tela leva para trocar de passo, com uma pausa de verdade para o que sai do armazenamento. */
async function breathe(page: Page): Promise<void> {
  for (let step = 0; step < 15; step += 1) await advance(page, 100);
  await page.waitForTimeout(100);
  for (let step = 0; step < 10; step += 1) await advance(page, 100);
}

export async function chooseTime(page: Page, day: string, hour: string): Promise<void> {
  await tap(page, "radio", day);
  await tap(page, "radio", hour);
}

export async function book(page: Page): Promise<void> {
  await tap(page, "button", "Continuar");
  await page.getByLabel("Nome de quem vai se consultar").fill("Ana Souza");
  await page.getByLabel("WhatsApp para os avisos").fill("11 91234-5678");
  await tap(page, "button", /^Marcar /);
}

/** Do aceite até a pergunta dos remédios, já respondida. */
export async function answerUntilMedication(page: Page): Promise<void> {
  await tap(page, "link", "Responder agora");
  await tap(page, "button", "Aceito");
  await tap(page, "checkbox", "Comer melhor");
  await tap(page, "button", "Continuar");
  for (const [label, value] of [
    ["Dia", "12"],
    ["Mês", "03"],
    ["Ano", "1990"],
  ] as const)
    await page.getByRole("textbox", { name: label }).fill(value);
  await tap(page, "radio", "Prefiro falar na consulta");
  await tap(page, "button", "Continuar");
  await tap(page, "checkbox", "Falta de tempo");
  await tap(page, "button", "Continuar");
  await tap(page, "checkbox", "Nenhum destes");
  await tap(page, "button", "Continuar");
  await tap(page, "radio", "Não");
}

/** Dos remédios até o almoço de um dia comum. */
export async function answerUntilLunch(page: Page): Promise<void> {
  await tap(page, "button", "Continuar");
  const title = page.getByRole("heading", { level: 1 });
  while (!(await title.innerText()).includes("num dia comum")) {
    const answer = page.getByRole("radio", { name: /^(Não|Como de tudo)$/ }).first();
    if (await answer.count()) await answer.dispatchEvent("click");
    await tap(page, "button", /^(Continuar|Falar na consulta)$/);
  }
  await page.getByRole("textbox", { name: "Manhã" }).fill("Café com leite e pão");
  // Por último: a mesa mostra a refeição que está sendo escrita.
  await page.getByRole("textbox", { name: "Almoço" }).fill("Arroz, feijão, couve e ovo");
  await breathe(page);
}
