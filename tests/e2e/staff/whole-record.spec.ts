import { hasNoBarrier } from "../support/axe";
import { ANA, anaBooked, booked, NEXT_WEEK } from "../support/people";
import { reads } from "../support/reading";
import { signsIn } from "../support/staff-steps";
import { expect, test } from "../support/test";

/** A mesma pessoa, que na segunda vez escreveu o nome inteiro. */
const ANA_MARIA = { name: "Ana Maria Souza", phone: ANA.phone };

test("junta as duas fichas da mesma pessoa, e separa quando era engano", async ({ page, clinic }) => {
  await anaBooked(clinic, NEXT_WEEK);
  await booked(clinic, ANA_MARIA, { day: "2030-09-13", start: 9 * 60 });
  await signsIn(page, "/painel/pacientes");
  await page.getByRole("link", { name: ANA.name }).click();
  await reads(page, ANA.name);
  await expect(page.getByRole("link", { name: "Mesmo WhatsApp: Ana Maria Souza" })).toBeVisible();

  await page.getByRole("button", { name: "É a mesma pessoa" }).click();
  await expect(page.getByText("Juntar a ficha de Ana Maria Souza nesta?")).toBeVisible();
  await hasNoBarrier(page);
  await page.getByRole("button", { name: "Juntar as fichas" }).click();
  await expect(page.getByText("Juntada com a ficha de Ana Maria Souza")).toBeVisible();
  await hasNoBarrier(page);

  await page.getByRole("button", { name: "Separar" }).click();
  await expect(page.getByRole("link", { name: "Mesmo WhatsApp: Ana Maria Souza" })).toBeVisible();
});

test("entrega a cópia de tudo, e apaga quem ainda não tem prontuário", async ({ page, clinic }) => {
  await anaBooked(clinic, NEXT_WEEK);
  await signsIn(page, "/painel/pacientes");
  await page.getByRole("link", { name: ANA.name }).click();
  await reads(page, ANA.name);

  const downloading = page.waitForEvent("download");
  await page.getByRole("link", { name: "Baixar uma cópia de tudo" }).click();
  expect((await downloading).suggestedFilename()).toMatch(/\.zip$/);

  await page.getByRole("button", { name: "Apagar o cadastro" }).click();
  await expect(page.getByText("Apagar tudo de Ana Souza? Não dá para desfazer.")).toBeVisible();
  await expect(page.getByText("A consulta marcada é cancelada, e a hora volta a ficar livre.")).toBeVisible();
  await hasNoBarrier(page);
  await page.getByRole("button", { name: "Apagar tudo" }).click();
  await reads(page, "Pacientes");
  await expect(page.getByRole("link", { name: ANA.name })).toHaveCount(0);
});
