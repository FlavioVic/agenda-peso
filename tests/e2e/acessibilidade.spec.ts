import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import { test } from "./test";

/** Sem animação, o contraste é medido no estado final da tela. */
test.use({ contextOptions: { reducedMotion: "reduce" } });

async function expectAccessible(page: Page, name: string) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  expect
    .soft(
      violations.map(({ id, nodes }) => `${id}: ${nodes.map((node) => node.target).join(" | ")}`),
      name,
    )
    .toEqual([]);
}

test("as páginas do paciente passam no axe", async ({ page }) => {
  await page.goto("/");
  await expectAccessible(page, "tipo de consulta");
  await page.getByRole("radio", { name: /Primeira consulta/ }).check();
  await page.getByRole("button", { name: "Online" }).click();
  await page.getByRole("button", { name: "Escolher dia e horário" }).click();
  await expectAccessible(page, "dia e horário");

  await page.goto("/consulta");
  await expectAccessible(page, "abrir consulta");
  await page.getByLabel("Código").fill("DEMQ23");
  await page.getByLabel("WhatsApp com DDD").fill("(11) 95555-0107");
  await page.getByRole("button", { name: "Abrir consulta" }).click();
  await page.getByRole("link", { name: "Preencher a anamnese" }).click();
  await expectAccessible(page, "consentimento");
  await page.getByRole("button", { name: "Começar" }).click();
  await page.getByRole("button", { name: "Concordo" }).click();
  await page.getByRole("button", { name: "Continuar" }).click();
  await expectAccessible(page, "pergunta com erro");
});

test("as páginas do nutricionista passam no axe", async ({ page }) => {
  await page.goto("/entrar");
  await expectAccessible(page, "entrar");
  await page.getByLabel("Senha").fill("demonstracao-local");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/agenda$/);
  for (const path of ["/agenda", "/agenda/semana", "/agenda/bloqueios", "/agenda/horarios", "/agenda/marcar"]) {
    await page.goto(path);
    await expectAccessible(page, path);
  }
  await page.goto("/agenda/semana");
  await page.getByRole("link", { name: /Marina Duarte/ }).click();
  await expect(page.getByRole("heading", { name: "Anamnese" })).toBeVisible();
  await expectAccessible(page, "consulta com anamnese");
});
