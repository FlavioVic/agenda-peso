import { hasNoBarrier } from "../support/axe";
import { at } from "../support/moment";
import { ANA, anaBooked, booked, BRUNO, NEXT_WEEK, sentAnswers, TUESDAY } from "../support/people";
import { reads } from "../support/reading";
import { signsIn } from "../support/staff-steps";
import { expect, test } from "../support/test";

test("nenhuma barreira em nenhuma tela do painel, com um dia de trabalho dentro", async ({
  page,
  clinic,
  travelTo,
}) => {
  await sentAnswers(await anaBooked(clinic, TUESDAY));
  await booked(clinic, BRUNO, NEXT_WEEK);
  await travelTo(at("2030-09-03", "10h45"));

  await page.goto("/painel");
  await reads(page, "Entrar");
  await hasNoBarrier(page);
  await signsIn(page);
  await reads(page, "Agora: Ana Souza");
  await hasNoBarrier(page);

  await page.getByRole("link", { name: "Abrir consulta" }).click();
  await reads(page, ANA.name);
  await page.getByRole("button", { name: "Marcar retorno" }).click();
  await hasNoBarrier(page);
  await page.getByRole("link", { name: "Ver a ficha" }).click();
  await expect(page.getByRole("heading", { name: "Próxima consulta" })).toBeVisible();
  await page.getByRole("button", { name: "Anotar medidas" }).click();
  await hasNoBarrier(page);

  for (const [place, title] of [
    ["Semana", "2 a 6 de setembro"],
    ["Pacientes", "Pacientes"],
    ["Avisos", "Avisos"],
    ["Ajustes", "Ajustes"],
  ] as const) {
    await page.getByRole("link", { name: place }).click();
    await reads(page, title);
    await hasNoBarrier(page);
  }
});
