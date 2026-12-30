import { readFile } from "node:fs/promises";
import { readPdf } from "../../unit/pdf/read-pdf";
import {
  accepts,
  answersOnlyWhatIsRequired,
  choose,
  choosesTime,
  goesOn,
  leavesForTheVisit,
  mark,
  saysWho,
  sends,
  write,
  writesBirthDate,
} from "../support/patient-steps";
import { booked, BRUNO, TUESDAY } from "../support/people";
import { reads } from "../support/reading";
import { COMPUTER } from "../support/screens";
import { opensVisitOf, signsIn } from "../support/staff-steps";
import { holdsProgram, wokeUp } from "../support/slow";
import { expect, test } from "../support/test";

test("marca no celular, responde tudo, e o consultório lê no painel e no PDF", async ({ page, anotherDevice }) => {
  await choosesTime(page, { day: "Quinta, 12 de setembro", time: "10h30" });
  await saysWho(page, "Clara Monteiro", "11955554444");
  await reads(page, /^Quinta, 12 de setembro, 10h30\s+Está marcado/);
  await page.getByRole("link", { name: "Responder agora" }).click();

  await accepts(page);
  await reads(page, "O que você quer alcançar?");
  await mark(page, "Ter mais disposição");
  await mark(page, "Outra coisa");
  await write(page, "O quê?", "Levar marmita para o trabalho");
  await goesOn(page);
  await reads(page, "Quando você nasceu?");
  await writesBirthDate(page, ["7", "11", "1985"]);
  await choose(page, "Feminino");
  await choose(page, "Nenhuma dessas");
  await goesOn(page);
  await reads(page, "O que mais atrapalha no dia a dia?");
  await mark(page, "Falta de tempo");
  await goesOn(page);
  await reads(page, "Tem algum problema de saúde?");
  await mark(page, "Pressão alta");
  await goesOn(page);
  await reads(page, "Toma algum remédio ou vitamina?");
  await choose(page, "Sim");
  await write(page, "Quais, e quanto de cada?", "Losartana 50 mg de manhã");
  await goesOn(page);
  await reads(page, "Alguma comida faz mal para você?");
  await choose(page, "Sim");
  await mark(page, "Amendoim");
  await goesOn(page);
  await reads(page, "O que você sente?");
  await mark(page, "Falta de ar ou garganta fechando");
  await goesOn(page);
  await reads(page, "Tem comida que você não come?");
  await write(page, "O que fica de fora?", "Jiló");
  await goesOn(page);
  await reads(page, "Faz alguma atividade física?");
  await choose(page, "Sim");
  await write(page, "Qual, e quantas vezes por semana?", "Caminhada, duas vezes");
  await goesOn(page);
  await reads(page, "O que você come num dia comum?");
  await write(page, "Almoço", "Arroz, feijão e couve");
  await goesOn(page);
  await reads(page, "Como você tem dormido?");
  await choose(page, "Mais ou menos");
  await goesOn(page);
  await reads(page, "Quer contar mais alguma coisa?");
  await write(page, "Seu recado", "Trabalho em pé o dia todo");
  await sends(page);
  await reads(page, "Pronto. Marina recebeu suas respostas.");

  // Voltou pela primeira página, no mesmo celular.
  await page.goto("/");
  await page.getByRole("link", { name: "Ver minha consulta" }).click();
  await reads(page, /^Quinta, 12 de setembro, 10h30/);

  const office = await anotherDevice(COMPUTER);
  await signsIn(office);
  await opensVisitOf(office, "Clara Monteiro");
  await expect(office.getByText("Reação forte a comida: amendoim")).toBeVisible();
  await expect(office.getByText("Trabalho em pé o dia todo")).toBeVisible();

  const downloading = office.waitForEvent("download");
  await office.getByRole("link", { name: "Baixar PDF" }).click();
  const { text } = readPdf(await readFile(await (await downloading).path()));
  const line = text.replace(/\s+/g, " ");
  for (const answer of ["Clara Monteiro", "Losartana 50 mg de manhã", "Arroz, feijão e couve", "Jiló"]) {
    expect(line).toContain(answer);
  }
});

test("on-line e com pressa, responde só o obrigatório, e o voltar do navegador anda uma pergunta", async ({ page }) => {
  await choosesTime(page, { mode: "On-line", day: "Sexta, 13 de setembro", time: "9h" });
  await saysWho(page, "Davi Lacerda", "11944443333");
  await reads(page, /^Sexta, 13 de setembro, 9h\s+Está marcado/);
  await page.getByRole("link", { name: "Responder agora" }).click();
  await accepts(page);
  await answersOnlyWhatIsRequired(page, { isOnline: true });

  await reads(page, "Tem comida que você não come?");
  await page.goBack();
  await reads(page, "Alguma comida faz mal para você?");
  await page.goBack();
  await reads(page, "Toma algum remédio ou vitamina?");
  await expect(page.getByRole("radio", { name: "Não" })).toBeChecked();
  await page.goForward();
  await page.goForward();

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
});

test("outra pessoa marca a mesma hora antes, e quem perdeu escolhe outra sem escrever de novo", async ({
  page,
  clinic,
}) => {
  await choosesTime(page, { day: "Terça, 3 de setembro", time: "10h30" });
  await booked(clinic, BRUNO, TUESDAY);
  await saysWho(page, "Elisa Prates", "11933332222");

  await reads(page, "Marque sua consulta com Marina Lopes");
  await expect(page.getByText(/^Alguém marcou essa hora antes/)).toBeVisible();
  await expect(page.getByRole("radio", { name: "10h30" })).toBeDisabled();

  await choose(page, "15h");
  await goesOn(page);
  await reads(page, "Terça, 3 de setembro, 15h");
  await expect(page.getByLabel("Nome de quem vai se consultar")).toHaveValue("Elisa Prates");
  await page.getByRole("button", { name: "Marcar terça, 15h" }).click();
  await reads(page, /^Terça, 3 de setembro, 15h\s+Está marcado/);
});

test("o voltar do navegador desfaz um passo em cada tela, e o avançar o refaz", async ({ page }) => {
  const welcome = "Como você quer entrar?";
  const calendar = "Marque sua consulta com Marina Lopes";
  await page.goto("/");
  await reads(page, welcome);
  await page.getByRole("link", { name: "Sou paciente" }).click();
  await reads(page, calendar);
  await page.goBack();
  await reads(page, welcome);
  await page.goForward();
  await reads(page, calendar);

  await page.getByRole("radio", { name: "Quinta, 12 de setembro" }).check();
  await page.getByRole("radio", { name: "10h30", exact: true }).check();
  await page.getByRole("button", { name: "Continuar" }).click();
  await reads(page, "Quinta, 12 de setembro, 10h30");
  await page.goBack();
  await reads(page, calendar);
  await expect(page.getByRole("radio", { name: "10h30", exact: true })).toBeChecked();
  await page.goForward();
  await reads(page, "Quinta, 12 de setembro, 10h30");
  await saysWho(page, "Clara Monteiro", "11955554444");
  await reads(page, /^Quinta, 12 de setembro, 10h30\s+Está marcado/);

  // Já marcada, voltar leva à consulta, e não a marcar outra vez.
  await page.goBack();
  await page.waitForURL("**/consulta");
  await reads(page, /^Quinta, 12 de setembro, 10h30/);
  await page.getByRole("link", { name: "Responder agora" }).click();
  await reads(page, "Podemos usar suas respostas?");
  await page.goBack();
  await reads(page, /^Quinta, 12 de setembro, 10h30/);
});

test("quem passa os dias antes de a página terminar de carregar não volta para o começo", async ({ page }) => {
  const arrive = await holdsProgram(page);
  await page.goto("/marcar", { waitUntil: "commit" });
  const day = page.getByRole("radio", { name: "Quinta, 12 de setembro", exact: true });
  await day.evaluate((input) => input.parentElement!.scrollIntoView({ inline: "center", block: "nearest" }));
  arrive();
  await wokeUp(page);
  await expect(day).toBeInViewport({ ratio: 0.9 });
  await day.check();
  await expect(page.getByRole("radio", { name: "14h", exact: true })).toBeEnabled();
});
