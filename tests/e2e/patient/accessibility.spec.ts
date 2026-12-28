import type { Page } from "@playwright/test";
import { hasNoBarrier } from "../support/axe";
import { doublesTheLetter, fits } from "../support/fit";
import {
  accepts,
  answersOnlyWhatIsRequired,
  choose,
  choosesTime,
  leavesForTheVisit,
  mark,
  seesItSaved,
  unlocks,
  writesBirthDate,
} from "../support/patient-steps";
import { ANA, anaBooked, NEXT_WEEK } from "../support/people";
import { reads } from "../support/reading";
import { expect, test } from "../support/test";

test("nenhuma barreira do primeiro toque até a consulta marcada, nem nas páginas de sistema", async ({ page }) => {
  await page.goto("/");
  await reads(page, "Como você quer entrar?");
  await hasNoBarrier(page);
  await page.getByRole("link", { name: "Sou paciente" }).click();
  await reads(page, "Marque sua consulta com Marina Lopes");
  await hasNoBarrier(page);
  await choosesTime(page, { day: "Quinta, 12 de setembro", time: "10h30" });
  await page.getByRole("button", { name: /^Marcar/ }).click();
  await hasNoBarrier(page);
  await page.getByRole("button", { name: "Como usamos seus dados" }).click();
  await hasNoBarrier(page);
  for (const path of ["/consulta", "/nao-existe"]) {
    await page.goto(path);
    await page.getByRole("heading", { level: 1 }).waitFor();
    await hasNoBarrier(page);
  }
});

test("nenhuma barreira em cada pergunta, com as respostas abertas", async ({ page, clinic }) => {
  const ana = await anaBooked(clinic, { ...NEXT_WEEK, mode: "online" });
  await page.goto(await ana.link());
  await reads(page, "Quinta, 12 de setembro, 14h");
  await hasNoBarrier(page);
  await page.getByRole("link", { name: "Responder agora" }).click();
  await reads(page, "Para abrir suas respostas");
  await hasNoBarrier(page);
  await unlocks(page, ANA.lastDigits);
  await reads(page, "Podemos usar suas respostas?");
  await hasNoBarrier(page);
  await accepts(page);

  const questions: [title: string, answer: () => Promise<void>][] = [
    ["O que você quer alcançar?", () => mark(page, "Outra coisa")],
    ["Quando você nasceu?", () => writesBirthDate(page, ["1", "5", "2018"]).then(() => choose(page, "Feminino"))],
    ["O que mais atrapalha no dia a dia?", async () => {}],
    ["Quais são seu peso e sua altura?", async () => {}],
    ["Tem algum problema de saúde?", () => mark(page, "Pressão alta")],
    ["Toma algum remédio ou vitamina?", () => choose(page, "Sim")],
    ["Alguma comida faz mal para você?", () => choose(page, "Sim").then(() => mark(page, "Ovo"))],
    ["O que você sente?", async () => {}],
    ["Tem comida que você não come?", async () => {}],
    ["Faz alguma atividade física?", () => choose(page, "Sim")],
    ["O que você come num dia comum?", async () => {}],
    ["Como você tem dormido?", async () => {}],
  ];
  for (const [title, answer] of questions) {
    await reads(page, title);
    await answer();
    await hasNoBarrier(page);
    const guardian = page.getByLabel("Nome do responsável");
    if (await guardian.isVisible()) await guardian.fill("Rosa Lima");
    await page.getByRole("button", { name: /^(Continuar|Falar na consulta)$/ }).click();
  }
  await reads(page, "Quer contar mais alguma coisa?");
  await page.getByRole("button", { name: "Mandar para Marina" }).click();
  await reads(page, "Pronto. Marina recebeu suas respostas.");
  await hasNoBarrier(page);
  await page.getByRole("button", { name: "Rever respostas" }).click();
  await reads(page, "O que você contou");
  await hasNoBarrier(page);
});

for (const [who, prepare] of [
  ["um celular de 320 px", (page: Page) => page.setViewportSize({ width: 320, height: 568 })],
  ["zoom de 200% num notebook", (page: Page) => page.setViewportSize({ width: 720, height: 450 })],
  ["a letra do sistema no dobro", doublesTheLetter],
] as const) {
  test(`com ${who}, tudo cabe e nenhuma resposta encosta na outra`, async ({ page, clinic }) => {
    await prepare(page);
    await page.goto("/");
    await reads(page, "Como você quer entrar?");
    await fits(page);
    await page.getByRole("link", { name: "Sou paciente" }).click();
    await reads(page, "Marque sua consulta com Marina Lopes");
    // Dia cheio: é quando as horas se apertam.
    await choose(page, "Quinta, 12 de setembro");
    await fits(page);
    const ana = await anaBooked(clinic, NEXT_WEEK);
    await page.goto(await ana.link());
    await reads(page, "Quinta, 12 de setembro, 14h");
    await fits(page);
    await page.getByRole("link", { name: "Responder agora" }).click();
    await unlocks(page, ANA.lastDigits);
    await accepts(page);
    await reads(page, "O que você quer alcançar?");
    await mark(page, "Comer melhor");
    // "Salvo" divide o alto da tela com o nome, o andamento e "Sair".
    await seesItSaved(page);
    await fits(page);
    await page.getByRole("button", { name: "Sair" }).click();
    await fits(page);
  });
}

test("num celular de 320 px, Salvo fica na linha do nome, fora da foto", async ({ page, clinic }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const ana = await anaBooked(clinic, NEXT_WEEK);
  await page.goto(await ana.link());
  await reads(page, "Quinta, 12 de setembro, 14h");
  await page.getByRole("link", { name: "Responder agora" }).click();
  await unlocks(page, ANA.lastDigits);
  await accepts(page);
  await answersOnlyWhatIsRequired(page);
  // Da décima em diante o andamento tem um número a mais.
  for (const title of ["Tem comida que você não come?", "Faz alguma atividade física?"]) {
    await reads(page, title);
    await leavesForTheVisit(page);
  }
  await reads(page, "O que você come num dia comum?");
  await page.getByRole("textbox", { name: "Manhã" }).fill("Café");
  await page.getByRole("textbox", { name: "Almoço" }).focus();
  await seesItSaved(page);
  const name = (await page.getByRole("img", { name: "Agenda Peso" }).boundingBox())!;
  const saved = (await page.getByText("Salvo", { exact: true }).boundingBox())!;
  expect(saved.y).toBeLessThan(name.y + name.height);
  await fits(page);
});

test("com a pergunta de sair aberta, a resposta em foco não fica atrás dela", async ({ page, clinic }) => {
  const ana = await anaBooked(clinic, NEXT_WEEK);
  await page.goto(await ana.link());
  await reads(page, "Quinta, 12 de setembro, 14h");
  await page.getByRole("link", { name: "Responder agora" }).click();
  await unlocks(page, ANA.lastDigits);
  await accepts(page);
  await reads(page, "O que você quer alcançar?");
  await page.getByRole("button", { name: "Sair" }).click();
  await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
  await page.getByRole("checkbox").first().focus();
  for (let left = (await page.getByRole("checkbox").count()) - 1; left > 0; left--) {
    await page.keyboard.press("Tab");
    const isInSight = await page.evaluate(() => {
      const { left, top, width, height } = document.activeElement!.getBoundingClientRect();
      return document.elementFromPoint(left + width / 2, top + height / 2) === document.activeElement;
    });
    expect(isInSight, await page.evaluate(() => document.activeElement!.closest("label")!.textContent)).toBe(true);
  }
});
