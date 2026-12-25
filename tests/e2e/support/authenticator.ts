import type { Instant } from "@/domain/scheduling/types";
import { decodeBase32 } from "@/infrastructure/security/base32";
import { codeAt } from "@/infrastructure/security/totp";

/** O aplicativo de códigos no celular de quem atende. */
export const totpCode = (secret: string, now: Instant) =>
  codeAt(decodeBase32(secret.replaceAll(" ", "")), Math.floor(Date.parse(now) / 30_000));
