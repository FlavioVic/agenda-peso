import type { Instant } from "@/domain/scheduling/types";
import type { Responsible } from "./patient-dto";

export interface FirstAccessInput extends Responsible {
  /** O que está em `SETUP_CODE`, de quem instalou. */
  setupCode: string;
  password: string;
}

export interface SignInInput {
  password: string;
  /** Do aplicativo ou de recuperação. Falta na primeira tentativa. */
  code?: string;
  /** "Este aparelho é só meu". */
  trustDevice: boolean;
}

export interface SessionView {
  id: string;
  /** Um assistente de IA, e não um navegador. */
  isAssistant: boolean;
  /** Como o aparelho se apresentou, já resumido: "Chrome no Windows". */
  device: string;
  startedAt: Instant;
  expiresAt: Instant;
  current: boolean;
}

export interface SecurityView {
  /** Vitrine: senha e códigos não mudam por aqui. */
  isShared: boolean;
  totpEnabled: boolean;
  recoveryCodesLeft: number;
  sessions: SessionView[];
  /** O que se cola no assistente. Nulo onde não há servidor. */
  connectorUrl: string | null;
}

export interface PasswordChange {
  current: string;
  next: string;
}

export interface PasswordRecovery {
  /** Um dos oito guardados. */
  code: string;
  next: string;
  /** Só quando a conta tem segundo fator. */
  appCode?: string;
}

export interface TotpSetup {
  secret: string;
  otpauthUrl: string;
}
