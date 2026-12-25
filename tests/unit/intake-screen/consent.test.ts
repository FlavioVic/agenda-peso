import { expect, test } from "vitest";
import { fullConsent, shortConsent } from "@/content/consent";
import { intake } from "@/content/intake";

const RESPONSIBLE = {
  professionalName: "Marina Lopes Prado",
  professionalCrn: "CRN-3 00000",
  privacyContact: "privacidade@exemplo.com.br",
  city: "São Paulo",
};
const { reader, purpose, adult, ...others } = intake.consent;
const brief = [reader, RESPONSIBLE.professionalName, RESPONSIBLE.professionalCrn, purpose, ...Object.values(others)];

test("o aceite tem até 45 palavras, contando a linha em cima do botão", () => {
  const words = [...brief, adult].join(" ").split(/\s+/);
  expect(words.length).toBeLessThanOrEqual(45);
});

test("diz quem lê, que é dado de saúde, para quê, por quanto tempo, que é opcional e quem pode aceitar", () => {
  const text = [...brief, adult].join(" ");
  for (const needed of ["Quem lê", "dados de saúde", "para a consulta", "20 anos", "30 dias", "opcional", "18 anos"])
    expect(text).toContain(needed);
});

test('o que saiu da frente está em "Ler tudo"', () => {
  const all = [...shortConsent(RESPONSIBLE), ...fullConsent(RESPONSIBLE).map(({ body }) => body)].join(" ");
  for (const needed of [
    "não podem usar seus dados para outra coisa",
    "Desistir não apaga",
    RESPONSIBLE.privacyContact,
    "pedir cópia",
  ])
    expect(all).toContain(needed);
});
