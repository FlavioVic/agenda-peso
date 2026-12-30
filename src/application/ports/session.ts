import type { Instant } from "@/domain/scheduling/types";

/** De onde veio o pedido. */
export interface Origin {
  address: string;
  /** Já resumido: "Chrome no Windows". */
  device: string;
  requestId: string;
}

/**
 * O que o aparelho do outro lado guarda para nós. No Next são cookies que o JavaScript da página não lê;
 * na demonstração, a memória do navegador. Nenhum valor daqui vale sem conferir no banco.
 */
export interface DeviceSession<Name extends string> {
  origin: Origin;
  read(): Promise<Record<Name, string | null>>;
  keep(name: Name, value: string, expiresAt: Instant): Promise<void>;
  forget(name: Name): Promise<void>;
}

export type PatientSession = DeviceSession<"link" | "unlock">;

/**
 * `knownDevice` só vem preenchido quando a assinatura confere. No aparelho marcado como só dele, `knownDevice`
 * dispensa o código por 90 dias. Nunca a senha.
 */
export type StaffSession = DeviceSession<"session" | "knownDevice"> & {
  /** O que a sessão precisa ser. Falta no navegador, que é `panel`. */
  use?: "connector";
};
