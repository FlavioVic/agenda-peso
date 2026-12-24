import { createHash, randomBytes } from "node:crypto";
import type { TokenService } from "@/application/ports";

const TOKEN_BYTES = 32;

/** São 256 bits aleatórios, então um SHA-256 simples já não tem volta. Sal e custo são para senha. */
export const tokenService: TokenService = {
  create: () => randomBytes(TOKEN_BYTES).toString("base64url"),
  hash: async (text) => createHash("sha256").update(text).digest("hex"),
};
