import { expect, type Page } from "@playwright/test";
import { reads } from "./reading";

interface Choice {
  kind?: "Primeira" | "Retorno";
  mode?: "Presencial" | "On-line";
  /** Como quem ouve a tela: "Quinta, 12 de setembro". */
  day: string;
  time: string;
}

export async function choosesTime(page: Page, { kind = "Primeira", mode = "Presencial", day, time }: Choice) {
  await page.goto("/marcar");
  await page.getByRole("radio", { name: kind }).check();
  await page.getByRole("radio", { name: mode }).check();
  await page.getByRole("radio", { name: day }).check();
  await page.getByRole("radio", { name: time, exact: true }).check();
  await page.getByRole("button", { name: "Continuar" }).click();
  await reads(page, `${day}, ${time}`);
}

export async function saysWho(page: Page, name: string, phone: string) {
  await page.getByLabel("Nome de quem vai se consultar").fill(name);
  await page.getByLabel("WhatsApp para os avisos").fill(phone);
  await page.getByRole("button", { name: /^Marcar/ }).click();
}

export const mark = (page: Page, answer: string) => page.getByRole("checkbox", { name: answer, exact: true }).check();
export const choose = (page: Page, answer: string) => page.getByRole("radio", { name: answer, exact: true }).check();
export const write = (page: Page, field: string, text: string) => page.getByLabel(field, { exact: true }).fill(text);

export const goesOn = (page: Page) => page.getByRole("button", { name: "Continuar", exact: true }).click();
/** Deixou em branco: a mesma ação muda de nome. */
export const leavesForTheVisit = (page: Page) => page.getByRole("button", { name: "Falar na consulta" }).click();
export const sends = (page: Page) => page.getByRole("button", { name: "Mandar para Marina" }).click();

export async function accepts(page: Page) {
  await reads(page, "Podemos usar suas respostas?");
  await page.getByRole("button", { name: "Aceito" }).click();
}

export async function writesBirthDate(page: Page, [day, month, year]: [string, string, string]) {
  await write(page, "Dia", day);
  await write(page, "Mês", month);
  await write(page, "Ano", year);
}

/** Do aceite até "Tem comida que você não come?", só com o que não dá para pular. */
export async function answersOnlyWhatIsRequired(page: Page, { isOnline = false } = {}) {
  await reads(page, "O que você quer alcançar?");
  await mark(page, "Comer melhor");
  await goesOn(page);
  await reads(page, "Quando você nasceu?");
  await writesBirthDate(page, ["12", "3", "1990"]);
  await choose(page, "Masculino");
  await goesOn(page);
  await reads(page, "O que mais atrapalha no dia a dia?");
  await leavesForTheVisit(page);
  if (isOnline) {
    await reads(page, "Quais são seu peso e sua altura?");
    await leavesForTheVisit(page);
  }
  await reads(page, "Tem algum problema de saúde?");
  await leavesForTheVisit(page);
  await reads(page, "Toma algum remédio ou vitamina?");
  await choose(page, "Não");
  await goesOn(page);
  await reads(page, "Alguma comida faz mal para você?");
  await choose(page, "Não");
  await goesOn(page);
}

export async function unlocks(page: Page, digits: string) {
  await page.getByLabel(/^Os 4 últimos números/).fill(digits);
  await page.getByRole("button", { name: "Abrir minhas respostas" }).click();
}

/** O aviso de salvo só aparece depois que o servidor respondeu. */
export const seesItSaved = (page: Page) => expect(page.getByText("Salvo", { exact: true })).toBeVisible();
