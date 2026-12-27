import { totpCode } from "../support/authenticator";
import { hasNoBarrier } from "../support/axe";
import { PASSWORD } from "../support/clinic";
import { doublesTheLetter, fits } from "../support/fit";
import { at } from "../support/moment";
import { ANA, anaBooked, booked, BRUNO, NEXT_WEEK, sentAnswers, TUESDAY } from "../support/people";
import { reads } from "../support/reading";
import { opensVisitOf, signsIn, typesPassword } from "../support/staff-steps";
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

test("nenhuma barreira no encaixe recusado, no bloqueio com gente dentro e na entrada com código", async ({
  page,
  clinic,
  anotherDevice,
}) => {
  await anaBooked(clinic, TUESDAY);
  await signsIn(page, "/painel/semana");
  await page.getByRole("button", { name: "Encaixar", exact: true }).click();
  const fitIn = page.getByRole("region", { name: "Quem você vai encaixar?" });
  await fitIn.getByRole("button", { name: "Paciente novo" }).click();
  await hasNoBarrier(page);
  await page.goto("/painel/semana");
  await page.getByRole("button", { name: "Bloquear" }).click();
  const block = page.getByRole("region", { name: "O que você quer bloquear?" });
  await block.getByRole("radio", { name: "Amanhã" }).check();
  await hasNoBarrier(page);
  await block.getByRole("button", { name: "Bloquear" }).click();
  // Numa lista, "Avisar" sozinho não diz quem.
  await expect(page.getByRole("button", { name: "Avisar Ana Souza" })).toBeVisible();
  await hasNoBarrier(page);

  await page.goto("/painel/ajustes");
  await page.getByRole("button", { name: "Ligar o código" }).click();
  await page.getByRole("textbox", { name: "Senha de hoje" }).fill(PASSWORD);
  await page.getByRole("button", { name: "Continuar" }).click();
  const secret = await page.getByText(/^([A-Z2-7]{4} ){7}[A-Z2-7]{4}$/).innerText();
  await hasNoBarrier(page);
  await page.getByLabel("Os 6 números do aplicativo").fill(totpCode(secret, clinic.now()));
  await page.getByRole("button", { name: "Ligar", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Guarde estes 8 códigos" })).toBeVisible();
  await hasNoBarrier(page);

  const office = await anotherDevice();
  await office.goto("/painel");
  await reads(office, "Entrar");
  await typesPassword(office);
  await reads(office, "Qual é o código?");
  await hasNoBarrier(office);
});

test("com o mouse, dá para passar os dias ao remarcar pela consulta e pela semana", async ({ page, clinic }) => {
  await anaBooked(clinic, TUESDAY);
  await signsIn(page);
  await opensVisitOf(page, ANA.name);
  await page.getByRole("button", { name: "Remarcar" }).click();
  await page.getByRole("button", { name: "Mais dias" }).click();
  await page.getByRole("button", { name: "Dias antes" }).click();

  await page.getByRole("link", { name: "Semana" }).click();
  await page.getByRole("button", { name: /Ana Souza/ }).click();
  await page.getByRole("button", { name: "Remarcar" }).click();
  await page.getByRole("button", { name: "Mais dias" }).click();
  await page.getByRole("button", { name: "Dias antes" }).click();
});

test("num celular de 320 px, os 6 números do código e os 8 de recuperação cabem", async ({ page, clinic }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await signsIn(page, "/painel/ajustes");
  await page.getByRole("button", { name: "Ligar o código" }).click();
  await page.getByRole("textbox", { name: "Senha de hoje" }).fill(PASSWORD);
  await page.getByRole("button", { name: "Continuar" }).click();
  const secret = await page.getByText(/^([A-Z2-7]{4} ){7}[A-Z2-7]{4}$/).innerText();
  const code = page.getByLabel("Os 6 números do aplicativo");
  await expect(code).toBeVisible();
  await fits(page);
  await code.fill(totpCode(secret, clinic.now()));
  await page.getByRole("button", { name: "Ligar", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Guarde estes 8 códigos" })).toBeVisible();
  await fits(page);
});

test("com zoom de 400%, o teclado chega a cada paciente sem que nada o cubra", async ({ page, clinic }) => {
  await anaBooked(clinic, TUESDAY);
  await booked(clinic, BRUNO, NEXT_WEEK);
  await signsIn(page, "/painel/pacientes");
  await page.setViewportSize({ width: 360, height: 225 });
  await page.getByRole("searchbox").focus();
  for (const { name } of [ANA, BRUNO]) {
    const line = page.getByRole("link", { name });
    for (let presses = 0; presses < 5 && !(await line.evaluate((link) => link === document.activeElement)); presses++)
      await page.keyboard.press("Tab");
    await expect(line).toBeFocused();
    expect(
      await line.evaluate((link) => {
        const { left, top, width, height } = link.getBoundingClientRect();
        return link.contains(document.elementFromPoint(left + width / 2, top + height / 2));
      }),
    ).toBe(true);
  }
});

for (const [where, viewport] of [
  ["computador", { width: 1440, height: 900 }],
  ["celular", { width: 390, height: 844 }],
] as const) {
  test(`com a letra do sistema no dobro, no ${where}, nenhuma tela do painel corre de lado`, async ({
    page,
    clinic,
  }) => {
    await anaBooked(clinic, TUESDAY);
    await page.setViewportSize(viewport);
    await doublesTheLetter(page);
    await signsIn(page);
    await fits(page);
    for (const place of ["Semana", "Pacientes", "Avisos", "Ajustes", "Hoje"]) {
      await page.getByRole("link", { name: place }).click();
      await expect(page.getByRole("link", { name: place })).toHaveAttribute("aria-current", "page");
      await fits(page);
    }
    await opensVisitOf(page, ANA.name);
    await fits(page);

    await page.getByRole("link", { name: "Ajustes" }).click();
    await page.getByRole("button", { name: /^Terça/ }).click();
    await fits(page);
    await page.getByRole("button", { name: "Ligar o código" }).click();
    await page.getByRole("textbox", { name: "Senha de hoje" }).fill(PASSWORD);
    await page.getByRole("button", { name: "Continuar" }).click();
    await expect(page.getByLabel("Os 6 números do aplicativo")).toBeVisible();
    await fits(page);
  });
}
