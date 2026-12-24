import type { Totp } from "@/application/ports";
import { tokenService } from "@/infrastructure/memory/tokens";

/**
 * O segundo fator do servidor, com o que o navegador tem no lugar do `node:crypto`. Os números e o endereço são os
 * mesmos: `tests/unit/demo/totp.test.ts` compara os dois.
 */
const ISSUER = encodeURIComponent("Agenda Peso");
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const STEP_MILLISECONDS = 30_000;
const DIGITS = 6;

/** Cada letra vale cinco bits, então letra sorteada já é base32. Trinta e duas são os 20 bytes da RFC 4226. */
const randomLetters = (length: number) =>
  Array.from(crypto.getRandomValues(new Uint8Array(length)), (byte) => ALPHABET[byte & 31]).join("");

function decodeBase32(text: string): Uint8Array<ArrayBuffer> {
  const bits = Array.from(text, (letter) => ALPHABET.indexOf(letter).toString(2).padStart(5, "0")).join("");
  return Uint8Array.from(bits.match(/.{8}/g) ?? [], (byte) => parseInt(byte, 2));
}

async function codeAt(secret: string, step: number): Promise<string> {
  const counter = new DataView(new ArrayBuffer(8));
  counter.setBigUint64(0, BigInt(step));
  const algorithm = { name: "HMAC", hash: "SHA-1" };
  const key = await crypto.subtle.importKey("raw", decodeBase32(secret), algorithm, false, ["sign"]);
  const digest = new DataView(await crypto.subtle.sign("HMAC", key, counter.buffer));
  const number = digest.getUint32(digest.getUint8(digest.byteLength - 1) & 15) & 0x7fffffff;
  return String(number % 10 ** DIGITS).padStart(DIGITS, "0");
}

export const browserTotp: Totp = {
  createSecret: () => randomLetters(32),

  uri: (secret) =>
    `otpauth://totp/${ISSUER}?secret=${secret}&issuer=${ISSUER}` +
    `&algorithm=SHA1&digits=${DIGITS}&period=${STEP_MILLISECONDS / 1000}`,

  async verify(secret, code, lastStep, now) {
    const typed = code.replaceAll(" ", "");
    const current = Math.floor(Date.parse(now) / STEP_MILLISECONDS);
    for (const step of [current, current - 1, current + 1]) {
      if (step > (lastStep ?? -1) && (await codeAt(secret, step)) === typed) return step;
    }
    return null;
  },

  createRecoveryCodes: () => Array.from({ length: 8 }, () => randomLetters(10)),
  hashRecoveryCode: (code) => tokenService.hash(`recovery ${code.toUpperCase().replaceAll(/[\s-]/g, "")}`),
};
