import { expect, type Page } from "@playwright/test";
import { PASSWORD } from "./clinic";
import { reads } from "./reading";

export async function typesPassword(page: Page, password = PASSWORD) {
  await page.getByLabel("Senha", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Entrar" }).click();
}

/** Abre o painel no endereço pedido, com a senha certa. */
export async function signsIn(page: Page, path = "/painel") {
  await page.goto(path);
  await reads(page, "Entrar");
  await typesPassword(page);
  await expect(page.getByRole("navigation", { name: "Painel" })).toBeVisible();
}

/** Da tela Hoje até a consulta de alguém. */
export async function opensVisitOf(page: Page, name: string) {
  await page.getByRole("link", { name: "Pacientes" }).click();
  await reads(page, "Pacientes");
  await page.getByRole("link", { name }).click();
  await reads(page, name);
  await page.getByRole("link", { name: "Abrir consulta" }).click();
  await expect(page.getByLabel("Anotações")).toBeVisible();
}
