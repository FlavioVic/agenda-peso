import { createHmac } from "node:crypto";

/**
 * HMAC-SHA-256 com a `LOOKUP_KEY`. Endereço de rede e código curto se adivinham por tentativa num hash comum;
 * sem a chave, que não está no banco, não há o que tentar. O uso entra na conta para um valor não servir noutro lugar.
 */
export const keyedHash = (key: Buffer, use: "device" | "rate" | "recovery", text: string): Buffer =>
  createHmac("sha256", key).update(`${use}\0${text}`).digest();
