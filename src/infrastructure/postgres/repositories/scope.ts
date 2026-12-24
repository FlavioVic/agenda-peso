import type { Cipher } from "@/application/ports";
import type { Transaction } from "../client";

/** O que todo repositório recebe: a transação aberta e o único profissional que ele enxerga. */
export interface Scope {
  tx: Transaction;
  professionalId: string;
  cipher: Cipher;
}
