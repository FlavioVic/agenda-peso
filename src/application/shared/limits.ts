import type { Limit, RateLimiter } from "@/application/ports";
import type { Instant } from "@/domain/scheduling/types";

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** Quantas vezes, em quanto tempo. O comentário diz de quem é a conta. */
export const LIMITS = {
  /** Endereço. */
  bookingOptions: { max: 60, windowSeconds: MINUTE },
  /** Endereço. Folgado porque operadora de celular divide um endereço entre muita gente. */
  book: { max: 10, windowSeconds: HOUR },
  /** Endereço, só o que marcou. Bem abaixo do teto do consultório: sozinha, uma rede não tranca a agenda dos outros. */
  bookDay: { max: 10, windowSeconds: DAY },
  /** O consultório inteiro. */
  bookAll: { max: 40, windowSeconds: DAY },
  /** Endereço. */
  wrongLink: { max: 30, windowSeconds: 15 * MINUTE },
  /** Link. */
  unlock: { max: 5, windowSeconds: 15 * MINUTE },
  /** Link. Sem este teto, os 4 números cairiam por tentativa em três semanas. */
  unlockEver: { max: 15, windowSeconds: 365 * DAY },
  /** Link. */
  saveDraft: { max: 60, windowSeconds: MINUTE },
  /** Link. */
  submitIntake: { max: 10, windowSeconds: HOUR },
  /** Link. */
  reschedule: { max: 10, windowSeconds: HOUR },
  /** Link. */
  cancel: { max: 10, windowSeconds: HOUR },
  /** Endereço de um aparelho que nunca entrou. */
  signIn: { max: 5, windowSeconds: 15 * MINUTE },
  /** Todos os aparelhos que nunca entraram, somados. */
  signInAll: { max: 30, windowSeconds: HOUR },
  /** Aparelho que já entrou. */
  signInKnown: { max: 5, windowSeconds: 15 * MINUTE },
  /** O mesmo recado do WhatsApp, que chega de novo quando a resposta demora. */
  replyOnce: { max: 1, windowSeconds: DAY },
  /** Telefone. Dois robôs conversando parariam aqui. */
  replies: { max: 10, windowSeconds: DAY },
  /** Uma versão das respostas. Se a IA recusar três vezes, amanhã tenta de novo. */
  summary: { max: 3, windowSeconds: DAY },
  /** O consultório inteiro. É o teto da conta da IA. */
  assistant: { max: 60, windowSeconds: DAY },
  /** Endereço. */
  connectorRegister: { max: 20, windowSeconds: HOUR },
  /** Endereço. */
  connectorToken: { max: 30, windowSeconds: 15 * MINUTE },
  /** Uma chave de assistente. */
  connectorCall: { max: 120, windowSeconds: MINUTE },
  /** Sessão. */
  pdf: { max: 60, windowSeconds: HOUR },
} satisfies Record<string, Limit>;

export type LimitName = keyof typeof LIMITS;

/** Um limite e de quem é a conta: `["book", origin.address]`. */
export type Counter = readonly [limit: LimitName, of: string];

export type Attempt =
  | { allowed: true; /** Deu certo: só erro ocupa lugar. */ giveBack: () => Promise<void> }
  | { allowed: false; limit: LimitName; retryAt: Instant };

const keyOf = ([limit, of]: Counter) => `${limit}:${of}`;

/** Conta a tentativa em todos os contadores, ou em nenhum quando um deles já encheu. */
export async function attempt(limiter: RateLimiter, counters: readonly Counter[]): Promise<Attempt> {
  const counted: Counter[] = [];
  const giveBack = async () => {
    for (const counter of counted) await limiter.release(keyOf(counter));
  };
  for (const counter of counters) {
    const decision = await limiter.hit(keyOf(counter), LIMITS[counter[0]]);
    if (!decision.allowed) {
      await giveBack();
      return { allowed: false, limit: counter[0], retryAt: decision.retryAt };
    }
    counted.push(counter);
  }
  return { allowed: true, giveBack };
}

/** O limite encheu, sem contar esta olhada. */
export const isExhausted = async (limiter: RateLimiter, counter: Counter): Promise<boolean> =>
  !(await limiter.check(keyOf(counter), LIMITS[counter[0]])).allowed;
