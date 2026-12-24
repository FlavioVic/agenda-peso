import nodemailer from "nodemailer";
import type { Mailer } from "@/application/ports";

export interface MailEnvironment {
  /** `smtps://usuario:senha@servidor:465` ou `smtp://…:587`. Vazio escreve no terminal em vez de enviar. */
  SMTP_URL?: string | undefined;
  MAIL_FROM?: string | undefined;
  /** O e-mail do nutricionista. É o único destinatário possível. */
  MAIL_TO?: string | undefined;
}

interface MailOptions {
  /** Vale para conectar e para cada silêncio do servidor. O despachante conta com isso para calcular a reserva. */
  timeoutMs?: number;
  log?: (line: string) => void;
}

export function createMailer(
  { SMTP_URL, MAIL_FROM, MAIL_TO }: MailEnvironment,
  { timeoutMs = 10_000, log = console.info }: MailOptions = {},
): Mailer {
  if (!SMTP_URL) {
    return {
      send: async ({ subject, text }) => log(`[e-mail não enviado: falta SMTP_URL]\nAssunto: ${subject}\n\n${text}\n`),
    };
  }
  if (!MAIL_FROM) throw new Error("Com SMTP_URL, defina também MAIL_FROM.");
  if (!MAIL_TO) throw new Error("Com SMTP_URL, defina também MAIL_TO.");
  const url = parseSmtpUrl(SMTP_URL);
  const transport = nodemailer.createTransport({
    url: url.href,
    // Sem isto, um servidor que não oferece criptografia receberia a senha em texto aberto.
    requireTLS: url.username !== "",
    connectionTimeout: timeoutMs,
    greetingTimeout: timeoutMs,
    socketTimeout: timeoutMs,
  });
  return {
    async send({ subject, text }) {
      await transport.sendMail({ from: MAIL_FROM, to: MAIL_TO, subject, text });
    },
  };
}

/** O endereço traz a senha, então a mensagem de erro nunca o repete. */
function parseSmtpUrl(text: string): URL {
  const url = URL.canParse(text) ? new URL(text) : null;
  if (url?.protocol === "smtp:" || url?.protocol === "smtps:") return url;
  throw new Error("SMTP_URL precisa começar com smtp:// ou smtps://.");
}
