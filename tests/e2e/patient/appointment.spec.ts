import { at } from "../support/moment";
import { choose, unlocks } from "../support/patient-steps";
import { ANA, anaBooked, NEXT_WEEK, sentAnswers, TUESDAY } from "../support/people";
import { reads } from "../support/reading";
import { expect, test } from "../support/test";

test("muda o horário, e a hora antiga volta para a agenda", async ({ page, clinic, anotherDevice }) => {
  const ana = await anaBooked(clinic, NEXT_WEEK);
  await page.goto(await ana.link());
  await reads(page, "Quinta, 12 de setembro, 14h");
  await page.getByRole("link", { name: "Mudar o horário" }).click();
  await reads(page, "Qual horário fica melhor?");
  await choose(page, "Sexta, 13 de setembro");
  await choose(page, "9h30");
  await page.getByRole("button", { name: "Mudar para sexta, 9h30" }).click();
  await reads(page, /^Sexta, 13 de setembro, 9h30/);

  const stranger = await anotherDevice();
  await stranger.goto("/marcar");
  await choose(stranger, "Quinta, 12 de setembro");
  await expect(stranger.getByRole("radio", { name: "14h", exact: true })).toBeEnabled();
  await choose(stranger, "Sexta, 13 de setembro");
  await expect(stranger.getByRole("radio", { name: "9h30", exact: true })).toHaveCount(0);
});

test("desiste de cancelar, depois cancela de verdade", async ({ page, clinic }) => {
  const ana = await anaBooked(clinic, NEXT_WEEK);
  await page.goto(await ana.link());
  await reads(page, "Quinta, 12 de setembro, 14h");
  await page.getByRole("button", { name: "Cancelar" }).click();
  await page.getByRole("button", { name: "Deixar marcada" }).click();
  await page.getByRole("button", { name: "Cancelar" }).click();
  await page.getByRole("button", { name: "Cancelar a consulta" }).click();
  await reads(page, /Consulta cancelada/);

  await page.reload();
  await reads(page, /Consulta cancelada/);
  await expect(page.getByRole("link", { name: "Marcar outra" })).toBeVisible();
});

test("a menos de 24 horas, mudar e cancelar viram uma conversa com o consultório", async ({
  page,
  clinic,
  travelTo,
}) => {
  const ana = await anaBooked(clinic, TUESDAY);
  await page.goto(await ana.link());
  await reads(page, "Terça, 3 de setembro, 10h30");

  // O celular está com a hora atrasada e ainda oferece cancelar. Quem decide é o servidor.
  await clinic.travelTo(at("2030-09-02", "11h"));
  await page.getByRole("button", { name: "Cancelar" }).click();
  await page.getByRole("button", { name: "Cancelar a consulta" }).click();
  await expect(page.getByText("Está perto da hora. Para cancelar, fale com o consultório.")).toBeVisible();

  await travelTo(at("2030-09-02", "11h"));
  await page.reload();
  await reads(page, "Terça, 3 de setembro, 10h30");
  await expect(page.getByText("Está perto da hora. Para mudar, fale com o consultório.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Falar com o consultório" })).toHaveAttribute("href", /wa\.me\/55119/);
  await expect(page.getByRole("link", { name: "Mudar o horário" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Cancelar" })).toHaveCount(0);
});

test("esconde as respostas deste aparelho e troca o link mandado para a pessoa errada", async ({
  page,
  clinic,
  anotherDevice,
}) => {
  const ana = await anaBooked(clinic, NEXT_WEEK);
  await sentAnswers(ana);
  const link = await ana.link();
  const stranger = await anotherDevice();
  await stranger.goto(link);
  await reads(stranger, "Quinta, 12 de setembro, 14h");

  await page.goto(link);
  await page.getByRole("link", { name: "Rever respostas" }).click();
  await unlocks(page, ANA.lastDigits);
  await reads(page, "O que você contou");
  await page.getByRole("button", { name: "Voltar para a consulta" }).click();
  await reads(page, "Quinta, 12 de setembro, 14h");
  await page.getByRole("button", { name: "Guardar ou trocar o link" }).click();
  await page.getByRole("button", { name: "Esconder minhas respostas neste aparelho" }).click();
  await page.getByRole("button", { name: "Esconder", exact: true }).click();
  await expect(page.getByText("Pronto. Suas respostas estão escondidas.")).toBeVisible();

  await page.getByRole("button", { name: "Mandei o link para a pessoa errada" }).click();
  await page.getByRole("button", { name: "Trocar o link" }).click();
  await reads(page, "Para abrir suas respostas");
  await unlocks(page, ANA.lastDigits);
  await expect(page.getByText("Link trocado. Guarde o novo.")).toBeVisible();
  // De volta à consulta, com o novo à mão, sem abrir nada de novo.
  await reads(page, "Quinta, 12 de setembro, 14h");
  await expect(page.getByRole("button", { name: "Copiar o link" })).toBeVisible();

  await stranger.reload();
  await reads(stranger, "Abra pelo link que está no seu WhatsApp");
});

test("à vista só o que se usa sempre; deitado, a ação aparece sem rolar", async ({ page, clinic }) => {
  const ana = await anaBooked(clinic, NEXT_WEEK);
  await page.goto(await ana.link());
  await reads(page, "Quinta, 12 de setembro, 14h");
  const answer = page.getByRole("link", { name: "Responder agora" });
  // O endereço, a ação e cinco.
  const touches = await page
    .locator("form")
    .locator("a, button")
    .evaluateAll((all) =>
      all.filter((one) => one.checkVisibility() && !one.closest("[inert]")).map((one) => one.textContent),
    );
  expect(touches.length, touches.join(" | ")).toBeLessThanOrEqual(7);
  await expect(answer).toBeInViewport({ ratio: 1 });

  await page.setViewportSize({ width: 740, height: 360 });
  await expect(answer).toHaveCount(1);
  await expect(answer).toBeInViewport({ ratio: 1 });
});

test("link errado e link vencido dizem a mesma coisa", async ({ page, clinic, travelTo, anotherDevice }) => {
  const ana = await anaBooked(clinic, TUESDAY);
  const link = await ana.link();
  await page.goto(link);
  await reads(page, "Terça, 3 de setembro, 10h30");

  await travelTo(at("2030-10-15", "9h"));
  await page.reload();
  await reads(page, "Abra pelo link que está no seu WhatsApp");

  const stranger = await anotherDevice();
  await stranger.goto(`${link.slice(0, -4)}aaaa`);
  await reads(stranger, "Abra pelo link que está no seu WhatsApp");
});
