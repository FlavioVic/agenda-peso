import { expect, test } from "vitest";
import { nearChangeMail, patientMessages } from "@/content/notices";
import { LINK, PATIENT, PROFESSIONAL, readPhrases, SLOT } from "./phrases";

const { phrases } = await readPhrases();
/** O que o paciente lê, na tela e na conversa. */
const forPatients = phrases.filter(({ path }) =>
  /^(?:booking|appointment|intake|consent|system)|^notices\.patientMessages/.test(path),
);
const outsideConsent = forPatients.filter(({ path }) => !path.startsWith("consent."));
/** O que pode aparecer na tela bloqueada, na mesa do jantar. */
const onLockScreen = phrases.filter(({ path }) =>
  /^notices\.(?:patientMessages|nearChangeMail)|calendarText|openingLink|noteToSelf|alkMessage|changeMessage|todayMessage/.test(
    path,
  ),
);
const matching = (list: typeof phrases, rule: RegExp) => list.filter(({ text }) => rule.test(text));

test("o paciente não lê palavra de sistema nem de prontuário", () => {
  expect(
    matching(forPatients, /anamnese|link privado|token|aparelho novo|vers(?:ão|ões)|faltou|sess(?:ão|ões)/i),
  ).toEqual([]);
  expect(matching(outsideConsent, /prontuário/i)).toEqual([]);
  expect(matching(forPatients, /prontuário/i).length).toBeGreaterThan(0);
});

test("nada na tela bloqueada diz de que é a consulta", () => {
  expect(onLockScreen.length).toBeGreaterThan(20);
  expect(matching(onLockScreen, /nutri|diet|aliment|comida|peso|saúde|doença|remédio|exame|CRN/i)).toEqual([]);
});

test("nenhuma frase promete que uma mensagem vai chegar", () => {
  const promise =
    /(?:você|vai|vão) (?:vai )?receber|receberá|enviaremos|mandaremos|vamos (?:te )?(?:mandar|enviar|avisar)|vai chegar|(?:te|lhe) avis/i;
  expect(matching(outsideConsent, promise)).toEqual([]);
});

test("nenhuma frase cobra, julga ou promete corpo", () => {
  const scolding =
    /você (?:precisa|deve|deveria|tem que|esqueceu|não respondeu)|esqueceu|errad[oa] de comer|corpo|barriga chapada|peso ideal|sobrepeso|obes|saudáve|IMC|disciplina|força de vontade/i;
  expect(matching(forPatients, scolding)).toEqual([]);
});

test("no lado do paciente, peso só aparece no nome, nas medidas e em Ganhar peso", () => {
  const paths = matching(forPatients, /peso/i).map(({ path }) => path);
  expect([...new Set(paths)].sort()).toEqual(
    [
      "consent.consentText",
      "consent.fullConsent.body",
      "intake.intakeFields.weight.label",
      "intake.intakeOptions.goals.gain_weight",
      "intake.intakeScreens.measures.title",
      "system.system.productName",
    ].sort(),
  );
});

test.each(Object.entries(patientMessages))(
  "a mensagem %s cabe em 320 letras e traz nome, dia, hora e link",
  (kind, write) => {
    for (const asksAnswers of [true, false]) {
      const text = write({
        ...SLOT,
        patientFirstName: PATIENT,
        professionalName: PROFESSIONAL,
        link: LINK,
        asksAnswers,
      });
      expect(text.length).toBeLessThanOrEqual(320);
      expect(text).toContain(PATIENT);
      expect(text).toContain(PROFESSIONAL);
      expect(text).toContain("segunda, 22 de fevereiro");
      // Depois da consulta, a hora já não importa.
      if (kind !== "missed" && kind !== "agreed") expect(text).toContain("10h30");
      // Sozinho na linha: o aplicativo não junta pontuação ao endereço.
      expect(text.split("\n")).toContain(LINK);
    }
  },
);

test("o e-mail a quem atende conta o que mudou no dia, e o de marcar não fala de link", () => {
  const [booked = "", rescheduled = "", cancelled = ""] = (["booked", "rescheduled", "cancelled"] as const).map(
    (type) => nearChangeMail({ ...SLOT, type, link: "https://exemplo.test/painel" }).text,
  );
  expect(booked).toMatch(/marcou consulta para segunda, 22 de fevereiro, às 10h30/);
  expect(booked).not.toMatch(/link/i);
  expect(rescheduled).toMatch(/hora antiga ficou livre/);
  expect(cancelled).toMatch(/cancelou .* e a hora ficou livre/);
});

test("o lembrete termina com a pergunta que se responde na conversa", () => {
  const texts = phrases.filter(({ path }) => path === "notices.patientMessages.reminder");
  expect(texts).toHaveLength(2);
  for (const { text } of texts) expect(text).toMatch(/Pode responder aqui mesmo se vem\.$/);
});
