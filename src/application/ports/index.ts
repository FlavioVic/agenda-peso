import type { PasswordHasher, RateLimiter, TokenService, Totp } from "./access";
import type { IntakeDocument } from "./intake";
import type { Mailer } from "./notices";
import type { CalendarFile, Clock, IdGenerator, Links } from "./system";
import type { UnitOfWork } from "./unit-of-work";

export type * from "./access";
export type * from "./agenda";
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
  document: IntakeDocument;
  calendar: CalendarFile;
  links: Links;
}
