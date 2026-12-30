import { hasNoBarrier } from "../support/axe";
import { PASSWORD } from "../support/clinic";
import { SECRETS } from "../support/database";
import { reads } from "../support/reading";
import { typesPassword } from "../support/staff-steps";
import { expect, test } from "../support/test";

test("na primeira vez, quem atende cria a senha com o código da instalação e cai nos horários", async ({
  page,
  clinic,
  anotherDevice,
}) => {
  await clinic.forgetsPassword();
  await page.goto("/entrar");
  await reads(page, "Crie a sua senha");
  await hasNoBarrier(page);
  await page.getByLabel("Código de instalação").fill("um código qualquer");
  await page.getByLabel("Senha", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Continuar" }).click();
  await reads(page, "Quem atende aqui?");
  await hasNoBarrier(page);
  await page.getByLabel("Seu nome").fill("Rita Prado");
  await page.getByLabel("CRN").fill("CRN-3 11111");
  await page.getByLabel("Cidade").fill("Campinas");
  await page.getByLabel("Contato para pedidos sobre dados").fill("rita@exemplo.com.br");
  await page.getByRole("button", { name: "Abrir o consultório" }).click();

  // O código errado só se descobre no servidor, e o que já foi escrito continua lá.
  await reads(page, "Crie a sua senha");
  await expect(page.getByText("Esse código não serviu.")).toBeVisible();
  await page.getByLabel("Código de instalação").fill(SECRETS.SETUP_CODE);
  await page.getByRole("button", { name: "Continuar" }).click();
  await reads(page, "Quem atende aqui?");
  await expect(page.getByLabel("Seu nome")).toHaveValue("Rita Prado");
  await page.getByRole("button", { name: "Abrir o consultório" }).click();
  await reads(page, "Ajustes");

  const phone = await anotherDevice();
  await phone.goto("/entrar");
  await reads(phone, "Entrar");
  await typesPassword(phone);
  await expect(phone.getByRole("navigation", { name: "Painel" })).toBeVisible();
});
