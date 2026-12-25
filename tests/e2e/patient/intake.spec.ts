import {
  accepts,
  answersOnlyWhatIsRequired,
  choose,
  goesOn,
  mark,
  seesItSaved,
  unlocks,
  write,
} from "../support/patient-steps";
import { ANA, anaBooked, NEXT_WEEK, sentAnswers } from "../support/people";
import { reads } from "../support/reading";
import { COMPUTER } from "../support/screens";
import { opensVisitOf, signsIn } from "../support/staff-steps";
import { expect, test } from "../support/test";

test("para no meio, volta outro dia no mesmo ponto e manda o que já respondeu", async ({ page, clinic }) => {
  const ana = await anaBooked(clinic, NEXT_WEEK);
  await page.goto(await ana.link());
  await page.getByRole("link", { name: "Responder agora" }).click();
  await unlocks(page, ANA.lastDigits);
  await accepts(page);
  await answersOnlyWhatIsRequired(page);

  await reads(page, "Tem comida que você não come?");
  await write(page, "O que fica de fora?", "Jiló");
  await page.getByRole("button", { name: "Sair" }).click();
  await page.getByRole("button", { name: "Continuar depois" }).click();
  await reads(page, "Quinta, 12 de setembro, 14h");

  await page.reload();
  await page.getByRole("link", { name: "Continuar respondendo" }).click();
  await reads(page, "Tem comida que você não come?");
  await expect(page.getByLabel("O que fica de fora?")).toHaveValue("Jiló");
  await page.getByRole("button", { name: "Sair" }).click();
  await page.getByRole("button", { name: "Mandar o que já respondi" }).click();
  await reads(page, "Pronto. Marina recebeu suas respostas.");
});

test("no outro celular, o link pede os 4 números, e os dois aparelhos não se atropelam", async ({
  page,
  clinic,
  anotherDevice,
}) => {
  const ana = await anaBooked(clinic, NEXT_WEEK);
  const link = await ana.link();
  const tablet = await anotherDevice();
  for (const device of [page, tablet]) {
    await device.goto(link);
    await device.getByRole("link", { name: "Responder agora" }).click();
  }

  await unlocks(page, "0000");
  await expect(page.getByText(/^Não são esses/)).toBeVisible();
  await unlocks(page, ANA.lastDigits);
  await accepts(page);
  await reads(page, "O que você quer alcançar?");

  await unlocks(tablet, ANA.lastDigits);
  await reads(tablet, "O que você quer alcançar?");
  await mark(tablet, "Comer melhor");
  await seesItSaved(tablet);

  await mark(page, "Ganhar músculo");
  await expect(page.getByText(/^Você também respondeu em outro lugar/)).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "Ganhar músculo" })).toBeChecked();
});

test("a internet cai no meio, a pessoa continua, e tudo se salva quando ela volta", async ({
  page,
  context,
  clinic,
}) => {
  const ana = await anaBooked(clinic, NEXT_WEEK);
  await page.goto(await ana.link());
  await page.getByRole("link", { name: "Responder agora" }).click();
  await unlocks(page, ANA.lastDigits);
  await accepts(page);

  await reads(page, "O que você quer alcançar?");
  await context.setOffline(true);
  await mark(page, "Comer melhor");
  await goesOn(page);
  await reads(page, "Quando você nasceu?");
  await choose(page, "Feminino");
  await expect(page.getByText(/^Ainda não salvou/)).toBeVisible();

  await context.setOffline(false);
  await seesItSaved(page);
  await page.reload();
  await reads(page, "Quando você nasceu?");
  await expect(page.getByRole("radio", { name: "Feminino" })).toBeChecked();
});

test("corrige uma resposta já mandada, e o consultório vê o antes e o depois", async ({
  page,
  clinic,
  anotherDevice,
}) => {
  const ana = await anaBooked(clinic, NEXT_WEEK);
  await sentAnswers(ana);
  await page.goto(await ana.link());
  await page.getByRole("link", { name: "Rever respostas" }).click();
  await unlocks(page, ANA.lastDigits);

  await reads(page, "O que você contou");
  await page.getByRole("button", { name: /Remédios/ }).click();
  await reads(page, "Toma algum remédio ou vitamina?");
  await choose(page, "Sim");
  await write(page, "Quais, e quanto de cada?", "Vitamina D, uma por semana");
  await goesOn(page);
  await reads(page, "O que você contou");
  await page.getByRole("button", { name: "Mandar o que mudou" }).click();
  await reads(page, "Pronto. Marina recebeu suas respostas.");

  const office = await anotherDevice(COMPUTER);
  await signsIn(office);
  await opensVisitOf(office, ANA.name);
  await expect(office.getByRole("heading", { name: "O que a pessoa corrigiu" })).toBeVisible();
  await expect(office.getByText("Vitamina D, uma por semana").first()).toBeVisible();
});

test("marcar uma opção não tira as outras de debaixo do dedo", async ({ page, clinic }) => {
  const ana = await anaBooked(clinic, NEXT_WEEK);
  await page.goto(await ana.link());
  await page.getByRole("link", { name: "Responder agora" }).click();
  await unlocks(page, ANA.lastDigits);
  await accepts(page);
  await reads(page, "O que você quer alcançar?");

  const options = page.getByRole("checkbox");
  // Contado do alto da página: rolar até a opção não é ela que foge.
  const places = () =>
    options.evaluateAll((all) =>
      all.map((option) => option.getBoundingClientRect()).map(({ x, y }) => [x, Math.round(y + scrollY)]),
    );
  const before = await places();
  // "Outra coisa", a última, abre um campo embaixo de todas.
  for (const option of await options.all()) {
    await option.check();
    expect(await places()).toEqual(before);
  }
});
