import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { Totp } from "@/application/ports";
import { decodeBase32, encodeBase32 } from "./base32";
import { keyedHash } from "./keyed-hash";

const ISSUER = "Agenda Peso";
const STEP_SECONDS = 30;
const DIGITS = 6;
/** Um passo para cada lado: relógio de celular adianta e atrasa. */
const DRIFT = [-1, 0, 1];
const SECRET_BYTES = 20;
const RECOVERY_CODES = 8;
const RECOVERY_LETTERS = 10;

export function createTotp({ lookupKey }: { lookupKey: Buffer }): Totp {
  return {
    createSecret: () => encodeBase32(randomBytes(SECRET_BYTES)),

    // Montado à mão porque URLSearchParams escreve espaço como "+", e há aplicativo que mostra o sinal.
    uri: (secret) =>
      `otpauth://totp/${encodeURIComponent(ISSUER)}?secret=${secret}&issuer=${encodeURIComponent(ISSUER)}` +
      `&algorithm=SHA1&digits=${DIGITS}&period=${STEP_SECONDS}`,

    async verify(secret, code, lastStep, now) {
      const digits = code.replaceAll(" ", "");
      if (!/^\d{6}$/.test(digits)) return null;
      const key = decodeBase32(secret);
      const typed = Buffer.from(digits);
      const current = Math.floor(Date.parse(now) / 1000 / STEP_SECONDS);
      const steps = DRIFT.map((drift) => current + drift).filter((step) => step > (lastStep ?? -1));
      return steps.find((step) => timingSafeEqual(Buffer.from(codeAt(key, step)), typed)) ?? null;
    },

    createRecoveryCodes: () =>
      Array.from({ length: RECOVERY_CODES }, () => encodeBase32(randomBytes(7)).slice(0, RECOVERY_LETTERS)),

    hashRecoveryCode: async (code) =>
      keyedHash(lookupKey, "recovery", code.toUpperCase().replaceAll(/[\s-]/g, "")).toString("hex"),
  };
}

/** RFC 4226, seção 5.3: quatro bytes a partir de onde o último meio byte apontar, sem o sinal. */
export function codeAt(key: Buffer, step: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const digest = createHmac("sha1", key).update(counter).digest();
  const number = digest.readUInt32BE(digest.at(-1)! & 15) & 0x7fffffff;
  return String(number % 10 ** DIGITS).padStart(DIGITS, "0");
}
