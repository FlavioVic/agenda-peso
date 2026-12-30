import { describe, expect, it } from "vitest";
import { nearChangeMail, patientMessages } from "@/content/notices";
import { PATIENT_NOTICE_KINDS } from "@/domain/notices/types";
import { whatsappUrl } from "@/domain/notices/whatsapp";
import { at, MONDAY } from "./sample";

/** O que o aplicativo recebe: tudo o que vem depois de `text=`, decodificado como manda a RFC 3986. */
const received = (url: string) => decodeURIComponent(url.slice(url.indexOf("text=") + "text=".length));

describe("endereço do WhatsApp", () => {
  it.each([
    "Olá, João. Às 10h30 você está de férias?",
    "Pão & queijo #1 = 50% + café; e mais?",
    "Primeira linha\nsegunda linha\r\nterceira",
    "Aspas \"duplas\" e 'simples', barra \\ e /, <b>",
    "https://exemplo.test/c#Zm9v-YmFy_1?x=1&y=2",
    "🍐 e ção",
  ])("a mensagem chega inteira: %j", (text) => {
    const url = whatsappUrl("11900000002", text);
    expect(url).toMatch(/^https:\/\/wa\.me\/5511900000002\?text=[\w\-.!~*'()%]+$/);
    expect(received(url)).toBe(text);
    expect(new URL(url).searchParams.get("text")).toBe(text);
    expect(new URL(url).hash).toBe("");
  });

  it("sem texto, só abre a conversa", () => expect(whatsappUrl("1130000000")).toBe("https://wa.me/551130000000"));
});

describe("mensagens ao paciente", () => {
  const link = `https://exemplo.test/c#${"a".repeat(43)}`;
  const visit = {
    patientFirstName: "Maria",
    professionalName: "Bernardo Vasconcelos Figueiredo",
    day: MONDAY,
    start: at(10, 30),
    link,
    asksAnswers: true,
  };

  it.each(PATIENT_NOTICE_KINDS)("%s: primeiro nome, dia, hora, link e quem manda, em até 320 letras", (kind) => {
    const text = patientMessages[kind](visit);
    for (const part of ["Maria", "Bernardo", "15 de março", link]) expect(text).toContain(part);
    // Depois da consulta, a hora já não importa.
    if (kind !== "missed" && kind !== "agreed") expect(text).toContain("10h30");
    expect(text.length).toBeLessThanOrEqual(320);
    expect(text).not.toMatch(/undefined|null|\d{4}-\d{2}/);
  });

  it.each(PATIENT_NOTICE_KINDS)("%s: nada que pareça doença, sistema ou bronca", (kind) => {
    for (const asksAnswers of [true, false])
      expect(patientMessages[kind]({ ...visit, asksAnswers })).not.toMatch(
        /anamnese|nutri|prontu[aá]rio|token|link privado|aparelho novo|vers[aã]o|falt(ou|a)\b|sa[uú]de|dieta|peso|—|–/i,
      );
  });

  it("só fala das perguntas para quem ainda pode responder", () => {
    for (const kind of ["booked", "reminder", "link"] as const) {
      expect(patientMessages[kind](visit)).toMatch(/pergunta/);
      expect(patientMessages[kind]({ ...visit, asksAnswers: false })).not.toMatch(/pergunta|respostas/);
    }
  });

  it("o lembrete termina com a frase da ata", () => {
    expect(patientMessages.reminder(visit)).toMatch(/Pode responder aqui mesmo se vem\.$/);
  });
});

it("o e-mail ao nutricionista diz o que mudou, quando e onde ver, e mais nada", () => {
  const link = "https://exemplo.test/painel/consultas/1";
  const mail = nearChangeMail({ type: "cancelled", day: MONDAY, start: at(9), link });
  expect(mail.subject).toBe("Consulta cancelada: segunda, 15 de março, 9h");
  expect(mail.text).toContain(link);
  expect(nearChangeMail({ type: "rescheduled", day: MONDAY, start: at(9), link }).subject).toMatch(
    /^Consulta mudou para segunda/,
  );
  expect(nearChangeMail({ type: "booked", day: MONDAY, start: at(9), link }).subject).toMatch(
    /^Nova consulta: segunda/,
  );
});
