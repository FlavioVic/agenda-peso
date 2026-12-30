import { hasNoBarrier } from "../support/axe";
import { at } from "../support/moment";
import { ANA, anaBooked, NEXT_WEEK, sentAnswers, TUESDAY } from "../support/people";
import { reads } from "../support/reading";
import { PHONE } from "../support/screens";
import { opensVisitOf, signsIn } from "../support/staff-steps";
import { expect, test } from "../support/test";

test("no fim da consulta, marca que veio e o retorno em dois toques", async ({ page, clinic, travelTo }) => {
  await sentAnswers(await anaBooked(clinic, TUESDAY));
  await travelTo(at("2030-09-03", "11h20"));
  await signsIn(page);
  await reads(page, "Agora Ana Souza");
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

test("escreve o que ficou combinado, e o paciente lê no celular dele com os 4 números", async ({
  page,
  context,
  clinic,
  travelTo,
  anotherDevice,
}) => {
  await context.route("https://wa.me/**", (route) => route.fulfill({ body: "WhatsApp" }));
  await anaBooked(clinic, TUESDAY);
  await travelTo(at("2030-09-03", "11h20"));
  await signsIn(page);
  await page.getByRole("link", { name: "Abrir consulta" }).click();
  await reads(page, ANA.name);
  await page.getByRole("button", { name: "Anotar o que combinaram" }).click();
  await page.getByLabel("O que ficou combinado").fill("Feijão todo dia no almoço\nLanche das 16h na mochila");
  await hasNoBarrier(page);
  // Sem salvar, o paciente não vê nada, e o texto não se perde.
  await page.reload();
  await expect(page.getByText("Este pedaço não tinha sido salvo. Confira e salve.")).toBeVisible();
  await page.getByRole("button", { name: "Salvar combinados" }).click();
  await expect(page.getByText("Salvo. O paciente já pode ler.")).toBeVisible();
  const agreed = page.getByRole("region", { name: "Combinados" });
  await expect(agreed.getByRole("listitem")).toHaveText(["Feijão todo dia no almoço", "Lanche das 16h na mochila"]);
  await hasNoBarrier(page);

  const opening = page.waitForEvent("popup");
  await page.getByRole("button", { name: "Mandar os combinados" }).click();
  const chat = await opening;
  await chat.waitForURL("https://wa.me/**");
  const text = new URL(chat.url()).searchParams.get("text")!;
  expect(text).not.toContain("Feijão");

  const phone = await anotherDevice(PHONE);
  await phone.goto(/http\S+/.exec(text)![0]);
  await reads(phone, "O que vocês combinaram");
  await expect(phone.getByText("Feijão todo dia no almoço")).toHaveCount(0);
  await hasNoBarrier(phone);
  await phone.getByRole("button", { name: "Ver os combinados" }).click();
  await reads(phone, "Para ver o que vocês combinaram");
  await phone.getByLabel(/^Os 4 últimos números/).fill(ANA.lastDigits);
  await phone.getByRole("button", { name: "Ver os combinados" }).click();
  await reads(phone, "O que vocês combinaram");
  await expect(phone.getByRole("listitem")).toHaveText(["Feijão todo dia no almoço", "Lanche das 16h na mochila"]);
  await hasNoBarrier(phone);
  // Um mês depois, na cozinha: abre sem digitar de novo.
  await travelTo(at("2030-10-04", "8h"));
  await phone.reload();
  await expect(phone.getByText("Lanche das 16h na mochila")).toBeVisible();
});
