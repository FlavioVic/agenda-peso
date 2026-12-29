import { readFile } from "node:fs/promises";
import { readPdf } from "../../unit/pdf/read-pdf";
import { demo as test, expect } from "../support/demo-test";
import {
  accepts,
  answersOnlyWhatIsRequired,
  goesOn,
  leavesForTheVisit,
  saysWho,
  sends,
} from "../support/patient-steps";
import { reads } from "../support/reading";

test("sem servidor nenhum, marca, responde, e a consulta aparece no painel ao lado", async ({ page, context }) => {
  await page.goto("./");
  await page.getByRole("link", { name: "Sou paciente" }).click();
  await reads(page, "Marque sua consulta com Marina Lopes");
  await page.getByRole("radiogroup", { name: "Hora" }).getByRole("radio").first().check();
  await goesOn(page);
  await reads(page, /de setembro/);
  await saysWho(page, "Clara Monteiro", "11955554444");
  await reads(page, /Está marcado/);
  await page.getByRole("link", { name: "Responder agora" }).click();
  await accepts(page);
  await answersOnlyWhatIsRequired(page);
  for (const question of [
    "Tem comida que você não come?",
    "Faz alguma atividade física?",
    "O que você come num dia comum?",
    "Como você tem dormido?",
  ]) {
    await reads(page, question);
    await leavesForTheVisit(page);
  }
  await reads(page, "Quer contar mais alguma coisa?");
  await sends(page);
  await reads(page, "Pronto. Marina recebeu suas respostas.");

  const office = await context.newPage();
  await office.goto("./#/painel/pacientes");
  await office.getByLabel("Nome ou WhatsApp").fill("clara monteiro");
  await office.getByRole("link", { name: "Clara Monteiro" }).click();
  await office.getByRole("link", { name: "Abrir consulta" }).click();
  await reads(office, "Clara Monteiro");
  await expect(office.getByText("Comer melhor")).toBeVisible();
});

test("o painel já abre com gente dentro, baixa o PDF, e depois de sair a senha vem escrita", async ({ page }) => {
  await page.goto("./#painel");
  await reads(page, /^(Agora|Próxima consulta)/);
  await page.getByRole("link", { name: "Abrir consulta" }).click();
  await expect(page.getByLabel("Anotações")).toBeVisible();
  const name = await page.getByRole("heading", { level: 1 }).innerText();

  const downloading = page.waitForEvent("download");
  await page.getByRole("link", { name: "Baixar PDF" }).click();
  const { text } = readPdf(await readFile(await (await downloading).path()));
  expect(text.replace(/\s+/g, " ")).toContain(name);

  await page.getByRole("button", { name: "Sair" }).click();
  await reads(page, "Entrar");
  await page.getByRole("button", { name: "Entrar" }).click();
  await reads(page, /^(Agora|Próxima consulta)/);
});
