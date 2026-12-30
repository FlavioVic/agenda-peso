import { expect, test } from "vitest";
import { PATIENT, PATIENT_FULL_NAME, PROFESSIONAL, readPhrases } from "./phrases";

const { phrases, missing, unused } = await readPhrases();
const breaking = (rule: RegExp) => phrases.filter(({ text }) => rule.test(text));
/** `\b` só conhece letra sem acento: para ele, "opções" tem uma borda no meio. */
const word = (pattern: string, flags = "iu") => new RegExp(`(?<!\\p{L})(?:${pattern})(?!\\p{L})`, flags);

test("toda frase com dado tem exemplo, e nenhum exemplo sobra", () => {
  expect({ missing, unused }).toEqual({ missing: [], unused: [] });
  expect(phrases.length).toBeGreaterThan(500);
});

test("nenhuma frase sai vazia ou com dado faltando", () => {
  const blankOnPurpose = ["visit.visit.report.missing.sent"];
  expect(phrases.filter(({ path, text }) => !text.trim() && !blankOnPurpose.includes(path))).toEqual([]);
  expect(breaking(/undefined|null|NaN|\[object|\$\{/)).toEqual([]);
});

test.each([
  ["travessão", /[–—]/],
  ["emoji", /\p{Extended_Pictographic}/u],
  ["exclamação dupla", /![\s!]*!/],
  ["espaço sobrando", /^ | $| {2}| [,.;:?!]/],
  ["três pontos", /\.\.\.|…/],
  ["ponto e vírgula fora do aceite", /^(?!.*necessárias precisam).*;/],
  ["por favor", word("por favor|por gentileza")],
  ["ops", word("ops|oops|opa|eita")],
  ["desculpa", word("desculpe|desculpa|infelizmente|lamentamos")],
  ["clique", word("cliqu(?:e|em|ar)|clicar|clicando")],
  ["Pular", word("pul(?:e|ar|ou)")],
  ["aviso de protótipo", word("protótipo|demonstração|versão de teste")],
  ["elogio de aplicativo", word("com sucesso|incrível|parabéns|muito bem|jornada|que tal|vamos lá|prontinho")],
  ["palavra de sistema", word("válid[oa]|inválid[oa]|obrigatóri[oa]|campo obrigatório|erro|falha")],
  ["botão que não diz o que faz", /^(?:enviar|ok|confirmar|submeter|sim, continuar)$/i],
])("nada com %s", (_, rule) => {
  expect(breaking(rule)).toEqual([]);
});

test("nenhuma palavra em caixa alta, fora as siglas que todo mundo usa", () => {
  const known = new Set(["CRN", "DDD", "IA", "PDF", "QR"]);
  const shouted = phrases.flatMap(({ path, text }) =>
    (text.replaceAll(/https?:\S+/g, "").match(/\p{Lu}{2,}/gu) ?? [])
      .filter((found) => !known.has(found))
      .map((found) => `${path}: ${found}`),
  );
  expect(shouted).toEqual([]);
});

const withoutNames = (text: string) =>
  [PROFESSIONAL, PATIENT_FULL_NAME, PATIENT].reduce((rest, name) => rest.replaceAll(name, ""), text).trim();
const longer = (paths: RegExp, limit: number) =>
  phrases
    .filter(({ path }) => paths.test(path) && !/^(?:consent\.(?:full|short)Consent|pdf)/.test(path))
    .map(({ path, text }) => ({ path, text: withoutNames(text) }))
    .filter(({ text }) => text.length > limit);

test("título tem até 34 letras, sem contar o nome", () => {
  expect(longer(/[tT]itle$/, 34)).toEqual([
    // Frases que a ata fechou, uma por uma.
    { path: "appointment.appointment.past.title", text: "Essa consulta já passou. Quer marcar outra?" },
    { path: "appointment.appointment.noLink.title", text: "Abra pelo link que está no seu WhatsApp" },
    { path: "booking.booking.booked.title", text: "Está marcado. Não precisa confirmar." },
  ]);
});

test("dica tem até 60 letras", () => {
  expect(longer(/[hH]int(?:\.\w+)?$/, 60)).toEqual([]);
});

test("cada tela da conversa e cada confirmação é uma pergunta", () => {
  const questions = phrases.filter(({ path }) => /^intake\.intakeScreens\.\w+\.title$|[qQ]uestion$/.test(path));
  expect(questions.filter(({ text }) => !text.includes("?"))).toEqual([]);
});
