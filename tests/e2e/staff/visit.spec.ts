import { at } from "../support/moment";
import { ANA, anaBooked, NEXT_WEEK, sentAnswers, TUESDAY } from "../support/people";
import { reads } from "../support/reading";
import { opensVisitOf, signsIn } from "../support/staff-steps";
import { expect, test } from "../support/test";

test("no fim da consulta, marca que veio e o retorno em dois toques", async ({ page, clinic, travelTo }) => {
  await sentAnswers(await anaBooked(clinic, TUESDAY));
  await travelTo(at("2030-09-03", "11h20"));
  await signsIn(page);
  await reads(page, "Agora: Ana Souza");
  await page.getByRole("link", { name: "Abrir consulta" }).click();
  await reads(page, ANA.name);
  await page.getByRole("button", { name: "Veio" }).click();
  await page.getByRole("button", { name: "Marcar retorno" }).click();
  await page.getByRole("button", { name: /^Marcar .*10h30$/ }).click();
  await expect(page.getByText(/^Retorno marcado: .*10h30\.$/)).toBeVisible();
});

test("a internet cai enquanto anota, e a anotação se salva quando ela volta", async ({ page, context, clinic }) => {
  await anaBooked(clinic, NEXT_WEEK);
  await signsIn(page);
  await opensVisitOf(page, ANA.name);
  const note = page.getByLabel("Anotações");
  await note.fill("Dorme mal desde maio.");
  await expect(page.getByText(/^Salvo às/)).toBeVisible();

  await context.setOffline(true);
  await note.fill("Dorme mal desde maio. Trocar o jantar.");
  await expect(page.getByText("Ainda não salvou. O texto está guardado neste aparelho.")).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByText(/^Salvo às/)).toBeVisible();

  await page.reload();
  await expect(note).toHaveValue("Dorme mal desde maio. Trocar o jantar.");
});
