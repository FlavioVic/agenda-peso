import { createHash } from "node:crypto";
import { expect, test } from "vitest";
import { CONSENT_VERSION, consentFootnote, consentText, shortConsent } from "@/content/consent";
import { RESPONSIBLE } from "./phrases";

/** O resumo do texto de cada versão que já valeu. Mudou uma palavra: versão nova, e uma linha nova aqui. */
const published: Record<string, string> = {
  "2026-12-24": "31c115c62afac764ee7c1b952b32f146ed802bc77a35323ad5d4e2020ac3ce94",
  "2026-12-25": "e233e2ed3ec767315b95c7281a47caff6f6e154829f7bf968a1dd7277d1b4e31",
  "2026-12-29": "49fe528e3494cd5ffbcfd600f374aa3b321e3015865f021ea14941e283e4bb36",
};

test("o texto do aceite não muda sem a versão mudar junto", () => {
  const digest = createHash("sha256").update(consentText(RESPONSIBLE)).digest("hex");
  expect(published[CONSENT_VERSION]).toBe(digest);
});

test("o curto tem até 45 palavras e diz quem lê, por quanto tempo e que é opcional", () => {
  const text = shortConsent({ ...RESPONSIBLE, professionalName: "Marina Lopes Prado" }).join(" ");
  expect(text.split(/\s+/).length).toBeLessThanOrEqual(45);
  for (const needed of ["Quem lê", "dados de saúde", "pelo menos 20 anos", "opcional", "18 anos"])
    expect(text).toContain(needed);
});

test("a data escrita no pé do texto é a da versão", () => {
  expect(CONSENT_VERSION).toBe("2026-12-29");
  expect(consentFootnote).toContain("29 de dezembro de 2026");
});
