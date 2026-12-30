import { at } from "../support/moment";
import { ANA, anaBooked, booked, BRUNO, NEXT_WEEK, TUESDAY } from "../support/people";
import { reads } from "../support/reading";
import { opensVisitOf, signsIn } from "../support/staff-steps";
import { expect, test } from "../support/test";

test("acha a ficha pelo nome, anota três medidas de uma vez e apaga a que errou", async ({ page, clinic }) => {
  await anaBooked(clinic, NEXT_WEEK);
  await signsIn(page, "/painel/pacientes");
  await page.getByLabel("Nome ou WhatsApp").fill("ana sou");
  await page.getByRole("link", { name: "Ana Souza" }).click();
  await reads(page, ANA.name);

  await page.getByRole("button", { name: "Anotar medidas" }).click();
  await page.getByRole("textbox", { name: "Peso" }).fill("68,4");
  await page.getByRole("textbox", { name: "Altura" }).fill("165");
  await page.getByRole("textbox", { name: "Cintura" }).fill("80");
  await page.getByRole("button", { name: "Salvar medidas" }).click();
  await expect(page.getByText("Medidas salvas.")).toBeVisible();
  await expect(page.getByRole("table", { name: "Peso" })).toContainText("68,4 kg");

  await page.getByRole("button", { name: "Apagar" }).click();
  await page.getByRole("button", { name: "Apagar medida" }).click();
  await expect(page.getByText("Medida apagada.")).toBeVisible();
  // Sai e volta: o que ficou é o que o servidor guardou.
  await page.getByRole("link", { name: "Pacientes" }).click();
  await page.getByRole("link", { name: ANA.name }).click();
  await reads(page, ANA.name);
  await expect(page.getByRole("region", { name: "Medidas" })).toContainText("80,0 cm");
  await expect(page.getByRole("region", { name: "Medidas" })).not.toContainText("68,4");
});

test("separa quem já veio e ficou sem retorno", async ({ page, clinic, travelTo }) => {
  await anaBooked(clinic, TUESDAY);
  await booked(clinic, BRUNO, NEXT_WEEK);
  await travelTo(at("2030-09-03", "11h20"));
  await signsIn(page);
  await opensVisitOf(page, ANA.name);
  await page.getByRole("button", { name: "Veio" }).click();
  await page.getByRole("link", { name: "Pacientes" }).click();
  await page.getByRole("radio", { name: "Sem retorno marcado, 1" }).check();
  await expect(page.getByRole("link", { name: ANA.name })).toBeVisible();
  await expect(page.getByRole("link", { name: BRUNO.name })).toHaveCount(0);
  await page.getByRole("radio", { name: "Todos" }).check();
  await expect(page.getByRole("link", { name: BRUNO.name })).toBeVisible();
});

test("quem não tem consulta marca o retorno a partir da ficha, em três toques", async ({ page, clinic }) => {
  const ana = await anaBooked(clinic, NEXT_WEEK);
  await ana.cancel();
  await signsIn(page, "/painel/pacientes");
  await page.getByRole("link", { name: ANA.name }).click();
  await reads(page, ANA.name);
  await expect(page.getByText("Nenhuma consulta marcada.")).toBeVisible();

  await page.getByRole("button", { name: "Marcar consulta" }).click();
  const panel = page.getByRole("region", { name: "Quem você vai encaixar?" });
  await expect(panel).toContainText(ANA.name);
  await panel.getByRole("textbox", { name: "Hora" }).fill("15h");
  await page.getByRole("button", { name: "Marcar segunda, 15h" }).click();
  await expect(page.getByText("Ana Souza: segunda, 2 de setembro, 15h.")).toBeVisible();

  await page.getByRole("button", { name: "Fechar" }).last().click();
  await reads(page, ANA.name);
  await expect(page.getByText("Segunda, 2 de setembro, 15h")).toBeVisible();
});

test("abre a conversa com a mensagem pronta, e só some da fila quando diz que mandou", async ({
  page,
  context,
  clinic,
}) => {
  await context.route("https://wa.me/**", (route) => route.fulfill({ body: "WhatsApp" }));
  await anaBooked(clinic, NEXT_WEEK);
  await signsIn(page, "/painel/avisos");
  await reads(page, "Avisos");
  const opening = page.waitForEvent("popup");
  await page.getByRole("button", { name: "Abrir no WhatsApp a mensagem para Ana Souza" }).click();
  const chat = await opening;
  await chat.waitForURL("https://wa.me/**");
  const { pathname, searchParams } = new URL(chat.url());
  expect(pathname).toBe("/5511912345678");
  expect(searchParams.get("text")).toContain("Oi, Ana. Aqui é Marina Lopes. Sua consulta está marcada");
  expect(searchParams.get("text")).toContain(`${clinic.url}/c#`);

  await expect(page.getByRole("button", { name: "Mandei" })).toBeVisible();
  // Logo depois de abrir, a fila não aceita toque: seria o segundo de um toque duplo.
  await page.clock.runFor(600);
  await page.getByRole("button", { name: "Mandei" }).click();
  await expect(page.getByText("Confirmar que está marcado")).toHaveCount(0);
});
