import { expect, type Page } from "@playwright/test";
import { test } from "./test";

const PASSWORD = "demonstracao-local";

async function signIn(page: Page) {
  await page.goto("/entrar");
  await page.getByLabel("Senha").fill(PASSWORD);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/agenda$/);
}

/** Escolhe o último dia livre do mês mostrado, para não disputar horário com os dados de exemplo. */
async function chooseSlot(page: Page) {
  await page
    .getByRole("button", { name: /horários livres/ })
    .last()
    .click();
  const time = page.getByRole("button", { name: /^\d{2}:\d{2}$/ }).first();
  await time.click();
  return (await time.textContent())!;
}

async function fillContact(page: Page, name: string, phone: string) {
  await page.getByLabel("Nome completo").fill(name);
  await page.getByLabel("WhatsApp com DDD").fill(phone);
}

async function book(page: Page, name: string, phone: string) {
  await page.goto("/");
  await page.getByRole("radio", { name: /Primeira consulta/ }).check();
  await page.getByRole("button", { name: "Online" }).click();
  await page.getByRole("button", { name: "Escolher dia e horário" }).click();
  const time = await chooseSlot(page);
  await page.getByRole("button", { name: "Continuar" }).click();
  await fillContact(page, name, phone);
  await page.getByRole("button", { name: "Confirmar consulta" }).click();
  await expect(page.getByRole("heading", { name: "Consulta confirmada" })).toBeVisible();
  return time;
}

test("paciente marca, responde à anamnese, e o nutricionista lê o resumo", async ({ page }, info) => {
  const patient = `Paciente ${info.project.name}`;
  const time = await book(page, patient, "(11) 95555-0190");

  // A confirmação já abre a anamnese; quem deixa para depois a reencontra em "Minha consulta".
  await page.getByRole("link", { name: "Depois" }).click();
  await page.getByRole("link", { name: "Preencher a anamnese" }).click();
  await page.getByRole("button", { name: "Concordo e quero começar" }).click();
  await expect(page.getByText("Marque esta opção para continuar.")).toBeVisible();
  await page.getByLabel(/Concordo com o uso dos meus dados de saúde/).check();
  await page.getByRole("button", { name: "Concordo e quero começar" }).click();

  // Obrigatórias: o erro aparece e o foco vai para o campo.
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page.getByLabel("Data de nascimento")).toBeFocused();
  await page.getByLabel("Data de nascimento").pressSequentially("14051992");
  await expect(page.getByLabel("Data de nascimento")).toHaveValue("14/05/1992");
  await page.getByLabel("Feminino").check();
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page.getByRole("heading", { name: "Seu objetivo" })).toBeVisible();

  // O rascunho sobrevive a uma recarga e volta à última pergunta respondida.
  await page.getByLabel("Emagrecer").check();
  await page.reload();
  await page.getByLabel(/Concordo com o uso dos meus dados de saúde/).check();
  await page.getByRole("button", { name: "Concordo e quero começar" }).click();
  await expect(page.getByLabel("Emagrecer")).toBeChecked();
  await page.getByRole("button", { name: "Voltar" }).click();
  await expect(page.getByLabel("Data de nascimento")).toHaveValue("14/05/1992");

  await page.getByRole("button", { name: "Continuar" }).click();
  await page.getByRole("button", { name: "Continuar" }).click();
  await page.getByRole("button", { name: "Pular" }).click();
  await page.getByRole("button", { name: "Pular" }).click();
  await page.getByLabel("Tireoide").check();
  await page.getByRole("button", { name: "Continuar" }).click();
  await page.getByLabel("Nenhuma").click();
  await page.getByLabel("Sim").click();
  await page.getByLabel("Quais e quanto?").fill("Levotiroxina 50 mcg");
  await page.getByRole("button", { name: "Continuar" }).click();
  await page.getByLabel("Sim").click();
  await page.getByLabel("A quê?").fill("Camarão");
  await page.getByRole("button", { name: "Continuar" }).click();
  await page.getByRole("button", { name: "Pular" }).click();
  await page.getByLabel("Preso").focus();
  await page.keyboard.press("Space");

  // Pelo teclado, escolher não avança; com um toque, sim.
  await page.keyboard.press("ArrowDown");
  await expect(page.getByLabel("Solto")).toBeChecked();
  await page.waitForTimeout(600);
  await expect(page.getByRole("heading", { name: "Seu intestino" })).toBeVisible();
  await page.getByLabel("Varia").click();
  await expect(page.getByRole("heading", { name: "Seu sono" })).toBeVisible();
  for (let screen = 0; screen < 4; screen++) await page.getByRole("button", { name: "Pular" }).click();

  // Mudar a resposta esconde o que dependia dela.
  await page.getByRole("button", { name: "Editar Saúde" }).click();
  for (let screen = 0; screen < 3; screen++) await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page.getByLabel("A quê?")).toHaveValue("Camarão");
  await page.getByLabel("Não", { exact: true }).check();
  await expect(page.getByLabel("A quê?")).toBeHidden();
  await page.getByRole("button", { name: "Enviar anamnese" }).click();
  await expect(page.getByText("Anamnese recebida.")).toBeVisible();
  // Nenhuma resposta de saúde fica no navegador depois do envio.
  expect(await page.evaluate(() => JSON.stringify(sessionStorage))).not.toContain("Levotiroxina");
  await expect(page.getByRole("link", { name: "Preencher a anamnese" })).toBeHidden();

  const code = (await page.getByText(/^Código/).textContent())!.replace("Código", "").trim();
  await page.getByRole("button", { name: "Sair desta consulta" }).click();
  await page.getByRole("textbox", { name: "Código" }).fill(code);
  await page.getByLabel("WhatsApp com DDD").fill("(11) 90000-0000");
  await page.getByRole("button", { name: "Abrir consulta" }).click();
  await expect(page.getByText("Não achei uma consulta com esse código e esse WhatsApp.")).toBeVisible();
  await expect(page.getByLabel("WhatsApp com DDD")).toHaveValue("(11) 90000-0000");
  await page.getByRole("textbox", { name: "Código" }).fill(code.toLowerCase());
  await page.getByLabel("WhatsApp com DDD").fill("+55 11 95555-0190");
  await page.getByRole("button", { name: "Abrir consulta" }).click();
  const date = await page.getByText(new RegExp(`, ${time}$`)).textContent();

  await signIn(page);
  await page.goto("/agenda/marcar");
  // Com 60 minutos ocupados, o mesmo horário não volta a ser oferecido.
  await page.getByRole("button", { name: new RegExp(`^${date!.split(",").slice(0, 2).join(",")}`) }).click();
  await expect(page.getByRole("button", { name: time, exact: true })).toBeHidden();
  await openFromWeek(page, patient, Number(/, (\d+) de /.exec(date!)![1]));
  await expect(page.getByRole("heading", { name: patient })).toBeVisible();
  await expect(page.getByText("Usa levotiroxina")).toBeVisible();
  await expect(page.getByText("Camarão")).toBeHidden();

  const pdfLink = page.getByRole("link", { name: "Baixar PDF" });
  const pdfUrl = (await pdfLink.getAttribute("href"))!;
  const [download] = await Promise.all([page.waitForEvent("download"), pdfLink.click()]);
  expect(download.suggestedFilename()).toMatch(/^anamnese-paciente-.*\.pdf$/);
  const pdf = await page.request.get(pdfUrl);
  expect(pdf.headers()["content-type"]).toBe("application/pdf");
  expect((await pdf.body()).subarray(0, 5).toString()).toBe("%PDF-");
  await page.context().clearCookies();
  await page.goto(pdfUrl);
  await expect(page).toHaveURL(/\/entrar$/);

  // O aviso por e-mail leva à consulta, depois da senha.
  const consultation = pdfUrl.replace("/pdf", "");
  await page.goto(`/entrar?consulta=${consultation.split("/").at(-1)}`);
  await page.getByLabel("Senha").fill(PASSWORD);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(new RegExp(`${consultation}$`));
});

async function openFromWeek(page: Page, patient: string, dayOfMonth: number) {
  await page.goto("/agenda/semana");
  const link = page.getByRole("link", { name: new RegExp(patient) });
  for (let week = 0; week < 6 && !(await link.isVisible()); week++) {
    const before = await page.getByRole("heading", { level: 2 }).textContent();
    await page.getByRole("link", { name: "Próximo" }).click();
    await expect(page.getByRole("heading", { level: 2 })).not.toHaveText(before!);
  }
  const header = page.getByRole("link", { name: new RegExp(` ${String(dayOfMonth).padStart(2, "0")}/\\d{2}$`) });
  const [column, event] = [(await header.boundingBox())!, (await link.boundingBox())!];
  expect(event.x + event.width / 2, "a consulta fica embaixo do dia dela").toBeGreaterThan(column.x);
  expect(event.x + event.width / 2).toBeLessThan(column.x + column.width);
  await link.click();
}

test("quem perde a corrida pelo horário escolhe outro sem redigitar os dados", async ({ page, browser }) => {
  const rival = await (await browser.newContext()).newPage();
  for (const tab of [page, rival]) {
    await tab.goto("/");
    await tab.getByRole("radio", { name: /Retorno/ }).check();
    await tab.getByRole("button", { name: "Presencial" }).click();
    await tab.getByRole("button", { name: "Escolher dia e horário" }).click();
    await chooseSlot(tab);
    await tab.getByRole("button", { name: "Continuar" }).click();
    await fillContact(tab, "Pessoa Apressada", "(11) 95555-0191");
  }
  await rival.getByRole("button", { name: "Confirmar consulta" }).click();
  await expect(rival.getByRole("heading", { name: "Consulta confirmada" })).toBeVisible();
  await page.getByRole("button", { name: "Confirmar consulta" }).click();
  await expect(page.getByText("Esse horário acabou de ser ocupado.")).toBeVisible();
  await chooseSlot(page);
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page.getByLabel("Nome completo")).toHaveValue("Pessoa Apressada");
  await page.getByRole("button", { name: "Confirmar consulta" }).click();
  await expect(page.getByRole("heading", { name: "Consulta confirmada" })).toBeVisible();

  await page.getByRole("link", { name: "Minha consulta" }).click();
  await page.getByRole("link", { name: "Remarcar" }).click();
  await chooseSlot(page);
  await page.getByRole("button", { name: /^Mudar para/ }).click();
  await expect(page.getByRole("heading", { name: "Consulta remarcada" })).toBeVisible();
  for (const tab of [page, rival]) {
    await tab.goto("/consulta");
    await tab.getByRole("button", { name: "Cancelar consulta" }).click();
    await tab.getByRole("button", { name: "Sim, cancelar" }).click();
    await expect(tab.getByRole("heading", { name: "Consulta cancelada" })).toBeVisible();
  }
});

test("a agenda exige senha", async ({ page }) => {
  for (const path of ["/agenda", "/agenda/semana", "/agenda/horarios", "/agenda/consultas/00000000-0000-4000-8000-000000000000"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/entrar$/);
  }
  await page.getByLabel("Senha").fill("chute");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByText("Senha incorreta.")).toBeVisible();
});

test("o nutricionista bloqueia um período e muda os horários", async ({ page }) => {
  await signIn(page);
  await page.goto("/agenda/bloqueios?dia=2030-06-03&hora=09:00");
  await page.getByLabel(/Motivo/).fill("Congresso");
  await page.getByRole("button", { name: "Bloquear", exact: true }).click();
  await expect(page.getByText("Período bloqueado.")).toBeVisible();
  await page.goto("/agenda?dia=2030-06-03");
  await expect(page.getByText("Congresso")).toBeVisible();
  await expect(page.getByRole("link", { name: "09:00 livre" })).toBeHidden();
  await page.goto("/agenda/bloqueios");
  await page.getByRole("listitem").filter({ hasText: "Congresso" }).getByRole("button").click();
  await expect(page.getByText("Congresso")).toBeHidden();

  await page.goto("/agenda/horarios");
  const start = page.getByLabel("Segunda, primeiro período, início");
  await start.fill("13:00");
  await page.getByRole("button", { name: "Salvar horários" }).click();
  await expect(page.getByText("Segunda: os horários estão fora de ordem. Nada foi salvo.")).toBeVisible();
  await start.fill("08:00");
  await page.getByRole("button", { name: "Salvar horários" }).click();
  await expect(page.getByText("Salvo.", { exact: true })).toBeVisible();
});

test("nenhuma página rola para o lado em telas estreitas", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await signIn(page);
  for (const path of ["/", "/consulta", "/agenda", "/agenda/semana", "/agenda/bloqueios", "/agenda/horarios", "/agenda/marcar"]) {
    await page.goto(path);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, path).toBeLessThanOrEqual(0);
  }
});

test("se a conexão cair ao confirmar, nada do que foi preenchido se perde", async ({ page, context }) => {
  await page.goto("/");
  await page.getByRole("radio", { name: /Retorno/ }).check();
  await page.getByRole("button", { name: "Presencial" }).click();
  await page.getByRole("button", { name: "Escolher dia e horário" }).click();
  await chooseSlot(page);
  await page.getByRole("button", { name: "Continuar" }).click();
  await fillContact(page, "Pessoa Sem Sinal", "(11) 95555-0192");
  await context.setOffline(true);
  await page.getByRole("button", { name: "Confirmar consulta" }).click();
  await expect(page.getByText("Não deu para falar com o servidor.")).toBeVisible();
  await context.setOffline(false);
  await page.getByRole("button", { name: "Confirmar consulta" }).click();
  await expect(page.getByRole("heading", { name: "Consulta confirmada" })).toBeVisible();
});
