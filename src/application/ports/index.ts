import type { PasswordHasher, RateLimiter, TokenService, Totp } from "./access";
import type { IntakeDocument } from "./intake";
import type { Archive } from "./archive";
import type { Assistant } from "./assistant";
import type { Mailer, Messenger } from "./notices";
import type { CalendarFile, Clock, IdGenerator, Links } from "./system";
import type { UnitOfWork } from "./unit-of-work";

export type * from "./access";
export type * from "./agenda";
export type * from "./archive";
export type * from "./assistant";
export type * from "./audit";
export type * from "./intake";
export type * from "./notices";
export type * from "./patients";
export type * from "./session";
export type * from "./system";
export type * from "./unit-of-work";

/** Tudo de que os casos de uso podem precisar. Cada um pede só a sua parte: `Pick<Dependencies, "unitOfWork" | "clock">`. */
export interface Dependencies {
  unitOfWork: UnitOfWork;
  clock: Clock;
  ids: IdGenerator;
  tokens: TokenService;
  passwords: PasswordHasher;
  totp: Totp;
  limiter: RateLimiter;
  mailer: Mailer;
  /** Nulo: a mensagem fica pronta e uma pessoa aperta enviar. */
  messenger: Messenger | null;
  /** Nulo: sem chave de IA, nada muda nas telas. */
  assistant: Assistant | null;
  document: IntakeDocument;
  archive: Archive;
  calendar: CalendarFile;
  links: Links;
}
