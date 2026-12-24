import { afterEach, describe, expect, it } from "vitest";
import { createMailer } from "@/infrastructure/mail";
import { openFakeSmtp, readMail } from "./fake-smtp";

const addresses = { MAIL_FROM: "Agenda Peso <agenda@exemplo.test>", MAIL_TO: "consultorio@exemplo.test" };
const mail = {
  subject: "Um paciente cancelou a consulta de terça, 16 de março, 9h",
  text: "Um paciente cancelou.\n\nVeja na agenda: https://exemplo.test/painel/consultas/0f8fad5b-d9cb-469f-a165-70867728950e",
};

let smtp: Awaited<ReturnType<typeof openFakeSmtp>> | undefined;
const open = async (options?: Parameters<typeof openFakeSmtp>[0]) => (smtp = await openFakeSmtp(options));
afterEach(async () => {
  await smtp?.close();
  smtp = undefined;
});

describe("e-mail por SMTP", () => {
  it("chega inteiro, com acento, só ao endereço do nutricionista", async () => {
    const { url, received } = await open();
    await createMailer({ SMTP_URL: url, ...addresses }).send(mail);
    expect(received).toHaveLength(1);
    expect(received[0]).toMatchObject({ from: "agenda@exemplo.test", to: ["consultorio@exemplo.test"] });
    expect(readMail(received[0]!.raw)).toMatchObject(mail);
  });

  it("assunto com quebra de linha não vira outro cabeçalho nem outro destinatário", async () => {
    const { url, received } = await open();
    await createMailer({ SMTP_URL: url, ...addresses }).send({ ...mail, subject: "Oi\r\nBcc: x@exemplo.test" });
    expect(received[0]!.to).toEqual(["consultorio@exemplo.test"]);
    expect(readMail(received[0]!.raw).head).not.toMatch(/^Bcc:/im);
  });

  it("lança quando o servidor recusa e quando ele não existe", async () => {
    const { url } = await open({ reject: true });
    await expect(createMailer({ SMTP_URL: url, ...addresses }).send(mail)).rejects.toThrow();
    await smtp!.close();
    await expect(createMailer({ SMTP_URL: url, ...addresses }).send(mail)).rejects.toThrow();
  });

  it("não espera para sempre por um servidor mudo", async () => {
    const { url } = await open({ mute: true });
    await expect(createMailer({ SMTP_URL: url, ...addresses }, { timeoutMs: 200 }).send(mail)).rejects.toThrow();
  });

  it("com senha no endereço, recusa mandar sem criptografia", async () => {
    const { url, received, commands } = await open();
    const withPassword = url.replace("smtp://", "smtp://usuario:segredo@");
    await expect(createMailer({ SMTP_URL: withPassword, ...addresses }).send(mail)).rejects.toThrow(/TLS/);
    expect(received).toEqual([]);
    expect(commands.join("\n")).not.toMatch(/AUTH|segredo/);
  });

  it("configuração pela metade falha ao ligar, e não na hora do aviso, sem mostrar a senha", () => {
    const url = "smtps://usuario:segredo@smtp.exemplo.test";
    expect(() => createMailer({ SMTP_URL: url, MAIL_FROM: addresses.MAIL_FROM })).toThrow("MAIL_TO");
    expect(() => createMailer({ SMTP_URL: url, MAIL_TO: addresses.MAIL_TO })).toThrow("MAIL_FROM");
    expect(() => createMailer({ SMTP_URL: "https://usuario:segredo@exemplo.test", ...addresses })).toThrow(
      /^(?!.*segredo).*SMTP_URL/,
    );
    expect(() => createMailer({ SMTP_URL: "segredo", ...addresses })).toThrow(/^(?!.*segredo).*SMTP_URL/);
  });
});

it("sem SMTP_URL, só escreve no terminal", async () => {
  const lines: string[] = [];
  await createMailer({ SMTP_URL: "" }, { log: (line) => lines.push(line) }).send(mail);
  expect(lines.join("\n")).toContain(mail.subject);
  expect(lines.join("\n")).toContain(mail.text);
  expect(lines.join("\n")).toMatch(/não enviado/);
});
