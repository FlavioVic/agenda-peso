/**
 * Resposta de tudo o que pode dar errado de um jeito esperado. Exceção fica para defeito e para rede.
 * É dado puro, então atravessa uma Server Action sem mudar.
 */
export type Result<T, E extends string> = Success<T> | Failure<E>;

export interface Success<T> {
  ok: true;
  value: T;
}

export interface Failure<E extends string> extends FailureDetails {
  ok: false;
  error: E;
}

export interface FailureDetails {
  /** Campo que a tela deve mostrar e focar. */
  fieldId?: string;
  /** Quando vale tentar de novo, em ISO 8601. Acompanha as travas por excesso de tentativas. */
  retryAt?: string;
  /** Cadastro que já existe com estes dados. Só no painel. */
  existingId?: string;
}

export const ok = <T>(value: T): Success<T> => ({ ok: true, value });

export const fail = <const E extends string>(error: E, details: FailureDetails = {}): Failure<E> => ({
  ok: false,
  error,
  ...details,
});

/** Para quem recebe um valor qualquer e só precisa saber se é uma recusa, como a transação que se desfaz. */
export const isFailure = (value: unknown): value is Failure<string> =>
  typeof value === "object" && value !== null && "ok" in value && value.ok === false && "error" in value;
