import type { PasswordHasher } from "@/application/ports";
import { type Bytes, encodeText, fromBase64, randomBytes, toBase64 } from "./bytes";

const SCHEME = "pbkdf2-sha256";

/**
 * PBKDF2 porque o navegador não tem scrypt. Só protege a senha da demonstração, que é pública: por isso as voltas
 * são poucas e a primeira tela não espera. Conta de verdade usa o scrypt do servidor.
 */
export function createLocalPasswords(rounds = 50_000): PasswordHasher {
  const derive = async (password: string, salt: Bytes): Promise<Bytes> => {
    const key = await crypto.subtle.importKey("raw", encodeText(password), "PBKDF2", false, ["deriveBits"]);
    const bits = await crypto.subtle.deriveBits(
      { name: "PBKDF2", hash: "SHA-256", salt, iterations: rounds },
      key,
      256,
    );
    return new Uint8Array(bits);
  };

  return {
    async hash(password) {
      const salt = randomBytes(16);
      return [SCHEME, toBase64(salt), toBase64(await derive(password, salt))].join("$");
    },
    async verify(password, hash) {
      const [scheme, salt, expected] = hash?.split("$") ?? [];
      const isReadable = scheme === SCHEME && salt !== undefined && expected !== undefined;
      const derived = await derive(password, isReadable ? fromBase64(salt) : randomBytes(16));
      return equals(derived, isReadable ? fromBase64(expected) : randomBytes(32)) && isReadable;
    },
  };
}

/** Percorre tudo mesmo depois de achar diferença, para o tempo não contar onde ela está. */
function equals(a: Bytes, b: Bytes): boolean {
  let difference = a.length ^ b.length;
  a.forEach((byte, index) => (difference |= byte ^ (b[index] ?? 0)));
  return difference === 0;
}
