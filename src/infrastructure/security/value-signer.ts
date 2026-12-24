import { timingSafeEqual } from "node:crypto";
import { keyedHash } from "./keyed-hash";

/** Para o cookie do aparelho conhecido: quem o recebe lê, mas não consegue mudar. */
export interface ValueSigner {
  sign(value: string): string;
  /** Nulo quando a assinatura não confere. */
  read(signed: string | null | undefined): string | null;
}

const SIGNATURE_LENGTH = 43;

export function createValueSigner(lookupKey: Buffer): ValueSigner {
  const signature = (value: string) => keyedHash(lookupKey, "device", value).toString("base64url");
  return {
    sign: (value) => `${value}.${signature(value)}`,
    read(signed) {
      if (!signed) return null;
      const dot = signed.lastIndexOf(".");
      const value = signed.slice(0, Math.max(dot, 0));
      const given = Buffer.from(signed.slice(dot + 1));
      if (!value || given.length !== SIGNATURE_LENGTH) return null;
      return timingSafeEqual(given, Buffer.from(signature(value))) ? value : null;
    },
  };
}
