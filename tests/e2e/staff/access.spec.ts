import { totpCode } from "../support/authenticator";
import { hasNoBarrier } from "../support/axe";
import { PASSWORD } from "../support/clinic";
import { at } from "../support/moment";
import { anaBooked, NEXT_WEEK } from "../support/people";
import { reads } from "../support/reading";
import { signsIn, typesPassword } from "../support/staff-steps";
import { expect, test } from "../support/test";

test("quem não entrou não vê o painel, e depois de entrar cai onde queria", async ({ page, clinic }) => {
  const ana = await anaBooked(clinic, NEXT_WEEK);
  await page.goto(await ana.link());
  await reads(page, "Quinta, 12 de setembro, 14h");

  // O link do paciente abre a consulta dele, e nada do consultório.
  await signsIn(page, "/painel/pacientes");
  await reads(page, "Pacientes");
  await page.getByRole("link", { name: "Ana Souza" }).click();
  await reads(page, "Ana Souza");

  await page.getByRole("button", { name: "Sair" }).click();
  await reads(page, "Entrar");
  await page.goBack();
  await reads(page, "Entrar");
  await expect(page.getByText("Ana Souza")).toHaveCount(0);
});

test("a senha escrita antes de a página terminar de carregar vale, e o botão acende", async ({ page }) => {
  let arrive = () => {};
  const slow = new Promise<void>((done) => (arrive = done));
  await page.route(/_next\/static\/.*\.js/, async (route) => {
    await slow;
    await route.continue();
  });
  await page.goto("/entrar", { waitUntil: "commit" });
  await page.getByLabel("Senha", { exact: true }).fill(PASSWORD);
  arrive();
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page.getByRole("navigation", { name: "Painel" })).toBeVisible();
});

test("pela primeira página, quem é nutricionista confere a senha escrita, entra e volta direto", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Sou nutricionista" }).click();
  await reads(page, "Entrar");
  await page.getByRole("button", { name: "Mostrar a senha" }).click();
  await expect(page.getByLabel("Senha", { exact: true })).toHaveAttribute("type", "text");
  await typesPassword(page, ` ${PASSWORD} `);
  await expect(page.getByRole("navigation", { name: "Painel" })).toBeVisible();

  await page.goto("/");
  await page.getByRole("link", { name: "Sou nutricionista" }).click();
  await expect(page.getByRole("navigation", { name: "Painel" })).toBeVisible();
});

test("cinco senhas erradas travam a entrada por um tempo", async ({ page, travelTo }) => {
  await page.goto("/painel");
  await reads(page, "Entrar");
  for (let attempt = 1; attempt <= 5; attempt++) {
    await typesPassword(page, `senha errada número ${attempt}`);
    await expect(page.getByText("Senha errada. Toque em Mostrar e confira.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Entrar" })).toBeEnabled();
  }
  await typesPassword(page);
  await expect(page.getByText(/^Foram muitas tentativas\. Tente de novo às 9h1\d\.$/)).toBeVisible();

  await travelTo(at("2030-09-02", "9h20"));
  await signsIn(page);
});

test("liga o código do celular, e a senha sozinha deixa de bastar", async ({ page, anotherDevice, clinic }) => {
  await signsIn(page, "/painel/ajustes");
  await page.getByRole("button", { name: "Ligar o código" }).click();
  // Uma sessão esquecida aberta não pode trocar a fechadura.
  await page.getByRole("textbox", { name: "Senha de hoje" }).fill(PASSWORD);
  await page.getByRole("button", { name: "Continuar" }).click();
  const secret = await page.getByText(/^([A-Z2-7]{4} ){7}[A-Z2-7]{4}$/).innerText();
  await page.getByLabel("Os 6 números do aplicativo").fill(totpCode(secret, clinic.now()));
  await page.getByRole("button", { name: "Ligar", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Guarde estes 8 códigos" })).toBeVisible();
  const [recoveryCode] = await page
    .getByRole("listitem")
    .filter({ hasText: /^[A-Z2-7 -]{10,12}$/ })
    .allInnerTexts();
  await page.getByRole("button", { name: "Já guardei" }).click();

  const office = await anotherDevice();
  await office.goto("/painel");
  await reads(office, "Entrar");
  await typesPassword(office);
  await reads(office, "Qual é o código?");
  await office.getByLabel("Os 6 números do aplicativo").fill("000000");
  await office.getByRole("button", { name: "Entrar" }).click();
  await expect(office.getByText(/^Esse código não serviu/)).toBeVisible();

  await office.getByRole("button", { name: "Usar um código de recuperação" }).click();
  await office.getByLabel("Código de recuperação").fill(recoveryCode!);
  await office.getByRole("button", { name: "Entrar" }).click();
  await expect(office.getByRole("navigation", { name: "Painel" })).toBeVisible();
});

test("trocar a senha põe para fora o outro computador", async ({ page, anotherDevice }) => {
  const forgotten = await anotherDevice();
  await signsIn(forgotten);
  await signsIn(page, "/painel/ajustes");

  await page.getByRole("button", { name: "Trocar a senha" }).click();
  await page.getByRole("textbox", { name: "Senha de hoje" }).fill(PASSWORD);
  await page.getByLabel("Senha nova").fill("outra mesa, agora no quintal");
  await page.getByRole("button", { name: "Trocar a senha" }).last().click();
  await expect(page.getByText("Senha trocada. Os outros aparelhos saíram.")).toBeVisible();

  await forgotten.getByRole("link", { name: "Pacientes" }).click();
  await reads(forgotten, "Entrar");
  await page.getByRole("link", { name: "Pacientes" }).click();
  await reads(page, "Pacientes");
});

test("esqueceu a senha: um código guardado troca, entra e põe os outros para fora", async ({ page, anotherDevice }) => {
  await signsIn(page, "/painel/ajustes");
  await page.getByRole("button", { name: "Fazer códigos" }).click();
  await page.getByRole("textbox", { name: "Senha de hoje" }).fill(PASSWORD);
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page.getByRole("heading", { name: "Guarde estes 8 códigos" })).toBeVisible();
  const [paper] = await page
    .getByRole("listitem")
    .filter({ hasText: /^[A-Z2-7 -]{10,12}$/ })
    .allInnerTexts();
  await page.getByRole("button", { name: "Já guardei" }).click();
  await expect(page.getByText("Pronto. Guarde bem os códigos.")).toBeVisible();

  const home = await anotherDevice();
  await home.goto("/entrar");
  await home.getByRole("button", { name: "Esqueci a senha" }).click();
  await reads(home, "Troque a senha");
  await hasNoBarrier(home);
  await home.getByLabel("Código de recuperação").fill("AAAAA-AAAAA");
  await home.getByLabel("Senha nova").fill("outra mesa, agora no quintal");
  await home.getByRole("button", { name: "Trocar e entrar" }).click();
  await expect(home.getByText(/^Esse código não serviu ou já foi usado/)).toBeVisible();
  await home.getByLabel("Código de recuperação").fill(paper!);
  await home.getByRole("button", { name: "Trocar e entrar" }).click();
  await expect(home.getByRole("navigation", { name: "Painel" })).toBeVisible();

  await page.getByRole("link", { name: "Pacientes" }).click();
  await reads(page, "Entrar");
  await typesPassword(page, "outra mesa, agora no quintal");
  await reads(page, "Pacientes");
});
