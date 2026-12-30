import type { Instant } from "@/domain/scheduling/types";

/** O segredo tem 32 bytes aleatórios e só existe em claro no aparelho; o sistema guarda o hash. */
export interface TokenService {
  /** Base64url, 43 letras. */
  create(): string;
  /** SHA-256 em hexadecimal. */
  hash(text: string): Promise<string>;
}

export interface AccessToken {
  hash: string;
  appointmentId: string;
  /** `link` abre a consulta. `unlock` abre as respostas, só no aparelho que o recebeu. */
  use: "link" | "unlock";
  /** O link a que um `unlock` está preso. */
  linkHash: string | null;
  createdBy: "booking" | "professional" | "notice";
  createdAt: Instant;
  expiresAt: Instant;
}

/** Token vencido ou cancelado se comporta como token que nunca existiu. */
export interface AccessTokenRepository {
  add(token: AccessToken): Promise<void>;
  find(hash: string, now: Instant): Promise<AccessToken | null>;
  /** Do mais velho para o mais novo. */
  active(appointmentId: string, now: Instant): Promise<AccessToken[]>;
  /** Cancelar um link cancela também os aparelhos liberados por ele. */
  revoke(hashes: string[], at: Instant): Promise<void>;
  /** Remarcar muda o vencimento de todos os que ainda valem. */
  setExpiry(appointmentId: string, use: AccessToken["use"], expiresAt: Instant): Promise<void>;
}

export interface Account {
  passwordHash: string;
  /** Segundo fator ligado. Nulo é desligado. */
  totpSecret: string | null;
  /** Mostrado em "ligar" e ainda sem o primeiro código certo. */
  pendingTotpSecret: string | null;
  /** Último passo aceito, para o mesmo código não valer duas vezes. */
  lastTotpStep: number | null;
  /** Aparelho conhecido antes disso volta a pedir o código. */
  devicesValidFrom: Instant;
}

/** A conta do nutricionista. Os segredos do segundo fator ficam cifrados. */
export interface AccountRepository {
  read(): Promise<Account>;
  update(changes: Partial<Account>): Promise<void>;
  /** Os códigos anteriores deixam de valer. */
  replaceRecoveryCodes(hashes: string[]): Promise<void>;
  /** `true` uma única vez por código, mesmo com dois pedidos ao mesmo tempo. */
  useRecoveryCode(hash: string, at: Instant): Promise<boolean>;
  /** Quantos ainda valem. */
  countRecoveryCodes(): Promise<number>;
}

export interface StaffSessionRecord {
  id: string;
  hash: string;
  /**
   * `panel` é o cookie do navegador. `code` é o passe de dois minutos que o assistente troca pela chave, e `connector` é
   * a chave dele. Um nunca vale pelo outro.
   */
  use: "panel" | "code" | "connector";
  device: string;
  startedAt: Instant;
  expiresAt: Instant;
  /** Nulo no aparelho que é só dele. */
  idleUntil: Instant | null;
}

/** Sessão encerrada ou vencida deixa de valer no pedido seguinte. */
export interface SessionRepository {
  add(session: StaffSessionRecord): Promise<void>;
  /** Também recusa a que passou de `idleUntil`. */
  find(hash: string, now: Instant): Promise<StaffSessionRecord | null>;
  touch(id: string, idleUntil: Instant): Promise<void>;
  active(now: Instant): Promise<StaffSessionRecord[]>;
  end(id: string, at: Instant): Promise<void>;
  endOthers(keepId: string, at: Instant): Promise<void>;
}

/** Compara em tempo constante e gasta o mesmo tempo quando não há hash para comparar. */
export interface PasswordHasher {
  hash(password: string): Promise<string>;
  verify(password: string, hash: string | null): Promise<boolean>;
}

/** Segundo fator pela RFC 6238. */
export interface Totp {
  createSecret(): string;
  /** Endereço `otpauth://` que o aplicativo lê no QR. */
  uri(secret: string): string;
  /** Devolve o passo aceito, sempre maior que `lastStep`, ou nulo quando o código não serve. */
  verify(secret: string, code: string, lastStep: number | null, now: Instant): Promise<number | null>;
  createRecoveryCodes(): string[];
  hashRecoveryCode(code: string): Promise<string>;
}

export interface Limit {
  max: number;
  windowSeconds: number;
}

export type RateDecision = { allowed: true } | { allowed: false; retryAt: Instant };

/** A conta vale para todos os servidores, e duas tentativas ao mesmo tempo nunca contam como uma. */
export interface RateLimiter {
  /** Conta a tentativa antes de ela acontecer. */
  hit(key: string, limit: Limit): Promise<RateDecision>;
  /** Só olha, sem contar. */
  check(key: string, limit: Limit): Promise<RateDecision>;
  /** Devolve a tentativa que deu certo, para o limite contar só erros. */
  release(key: string): Promise<void>;
}
