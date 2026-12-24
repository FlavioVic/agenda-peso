import type { TokenService } from "@/application/ports";
import { encodeText, randomBytes, toBase64, toHex } from "./bytes";

export const tokenService: TokenService = {
  create: () => toBase64(randomBytes(32)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", ""),
  hash: async (text) => toHex(new Uint8Array(await crypto.subtle.digest("SHA-256", encodeText(text)))),
};
