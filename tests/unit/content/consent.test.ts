import { createHash } from "node:crypto";
import { expect, test } from "vitest";
import { CONSENT_VERSION, consentFootnote, consentText, shortConsent } from "@/content/consent";
import { RESPONSIBLE } from "./phrases";

/** O resumo do texto de cada versão que já valeu. Mudou uma palavra: versão nova, e uma linha nova aqui. */
const published: Record<string, string> = {
  "2026-12-24": "31c115c62afac764ee7c1b952b32f146ed802bc77a35323ad5d4e2020ac3ce94",
};

test("o texto do aceite não muda sem a versão mudar junto", () => {
  const digest = createHash("sha256").update(consentText(RESPONSIBLE)).digest("hex");
  expect(published[CONSENT_VERSION]).toBe(digest);
});

test("o curto tem até 85 palavras e diz quem lê, por quanto tempo e que é opcional", () => {
  const text = shortConsent({ ...RESPONSIBLE, professionalName: "Marina Lopes Prado" }).join(" ");
  expect(text.split(/\s+/).length).toBeLessThanOrEqual(85);
  for (const needed of ["Quem lê é", "pelo menos 20 anos", "opcional", "18 anos"]) expect(text).toContain(needed);
});

test("a data escrita no pé do texto é a da versão", () => {
  expect(CONSENT_VERSION).toBe("2026-12-24");
  expect(consentFootnote).toContain("24 de dezembro de 2026");
});
