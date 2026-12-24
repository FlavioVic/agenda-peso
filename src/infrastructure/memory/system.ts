import type { Clock, IdGenerator, Mailer } from "@/application/ports";

export const systemClock: Clock = { now: () => new Date().toISOString() };

export const randomIds: IdGenerator = { next: () => crypto.randomUUID() };

export type Mail = Parameters<Mailer["send"]>[0];

/** Nada sai do aparelho: a mensagem só fica na lista. */
export function createMemoryMailer(): Mailer & { sent: Mail[] } {
  const sent: Mail[] = [];
  return {
    sent,
    async send(mail) {
      sent.push(mail);
    },
  };
}
