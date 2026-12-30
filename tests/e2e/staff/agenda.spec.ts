import { at } from "../support/moment";
import { ANA, anaBooked, sentAnswers, TUESDAY } from "../support/people";
import { reads } from "../support/reading";
import { signsIn } from "../support/staff-steps";
import { expect, test } from "../support/test";

test("encaixa fora do expediente com aviso, e nunca em cima de outra consulta", async ({ page, clinic }) => {
  await anaBooked(clinic, TUESDAY);
  await signsIn(page, "/painel/semana");
  await page.getByRole("button", { name: "Encaixar", exact: true }).click();
  const panel = page.getByRole("region", { name: "Quem você vai encaixar?" });
  await panel.getByRole("button", { name: "Paciente novo" }).click();
  await panel.getByLabel("Nome do paciente").fill("Bruno Teixeira");
  await panel.getByLabel("WhatsApp", { exact: true }).fill("11987654321");

  const time = panel.getByRole("textbox", { name: "Hora" });
  if (!(await time.isVisible())) await panel.getByRole("button", { name: "Mudar o dia ou a hora" }).click();
  await panel.getByRole("radio", { name: "Terça, 3 de setembro" }).check();
  await time.fill("10h45");
  await expect(panel.getByText("Já tem consulta nessa hora. Escolha outra.")).toBeVisible();
  await expect(panel.getByRole("button", { name: /^Marcar/ })).toBeDisabled();

  await time.fill("7h");
  await expect(panel.getByText("Fora do seu horário de atendimento.")).toBeVisible();
  await panel.getByRole("button", { name: "Marcar terça, 7h" }).click();
  await expect(page.getByText("Bruno Teixeira: terça, 3 de setembro, 7h.")).toBeVisible();
  await expect(page.getByRole("button", { name: /^7h, Bruno Teixeira/ })).toBeVisible();
});

test("bloqueia um dia com gente marcada: ninguém é cancelado, e o paciente não acha mais vaga ali", async ({
  page,
  clinic,
  anotherDevice,
}) => {
  await anaBooked(clinic, { day: "2030-09-03", start: 15 * 60 });
  await signsIn(page, "/painel/semana");
  await page.getByRole("button", { name: "Bloquear" }).click();
  const panel = page.getByRole("region", { name: "O que você quer bloquear?" });
  await panel.getByRole("radio", { name: "Amanhã" }).check();
  await expect(panel.getByText("1 consulta cai nesse período e continua marcada.")).toBeVisible();
  await expect(panel.getByText("Ana Souza")).toBeVisible();
  await panel.getByRole("button", { name: "Bloquear" }).click();
  await expect(page.getByText("Falta avisar estas pessoas:")).toBeVisible();
  await expect(page.getByRole("button", { name: /^15h, Ana Souza/ })).toBeVisible();

  const stranger = await anotherDevice();
  await stranger.goto("/marcar");
  await expect(stranger.getByRole("radio", { name: "Quarta, 4 de setembro" })).toBeEnabled();
  await expect(stranger.getByRole("radio", { name: "Terça, 3 de setembro" })).toHaveCount(0);
});

test("faltou, foi remarcada, e as respostas continuam com ela", async ({ page, clinic, travelTo }) => {
  await sentAnswers(await anaBooked(clinic, TUESDAY));
  await travelTo(at("2030-09-03", "11h45"));
  await signsIn(page, "/painel");
  await page
    .getByRole("link", { name: /^Ana Souza/ })
    .first()
    .click();
  await reads(page, ANA.name);
  await page.getByRole("button", { name: "Faltou" }).click();
  await page.getByRole("button", { name: "Remarcar" }).click();
  await page.getByRole("radio", { name: "Sexta, 6 de setembro" }).check();
  await page.getByRole("radio", { name: "9h", exact: true }).check();
  await page.getByRole("button", { name: "Mudar sem avisar" }).click();

  await expect(page.getByText("Agora é sexta, 6 de setembro, 9h.")).toBeVisible();
  await expect(page.getByText("Reação forte a comida: amendoim")).toBeVisible();
  await expect(page.getByRole("button", { name: "Faltou" })).toHaveCount(0);
});

test("na Semana do celular, passar o dedo troca o dia, e a tela que muda de tamanho não troca", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signsIn(page, "/painel/semana");
  const [monday, tuesday] = ["Segunda, 2 de setembro", "Terça, 3 de setembro"];
  const title = page.getByRole("heading", { level: 2, name: monday });
  await expect(title).toBeVisible();
  const slideTo = (left: number) =>
    title.evaluate((heading, left) => {
      let strip = heading.parentElement!;
      while (strip.scrollWidth <= strip.clientWidth) strip = strip.parentElement!;
      strip.scrollTo({ left, behavior: "instant" });
    }, left);

  // O navegador faz isto sozinho quando a largura muda e volta.
  await slideTo(390);
  await expect(page.getByRole("heading", { level: 2, name: tuesday })).toBeInViewport();
  await expect(title).toBeInViewport();
  await expect(page.getByRole("radio", { name: monday })).toBeChecked();

  await title.hover();
  await page.mouse.wheel(390, 0);
  await expect(page.getByRole("heading", { level: 2, name: tuesday })).toBeInViewport();
  await expect(page.getByRole("radio", { name: tuesday })).toBeChecked();
});
