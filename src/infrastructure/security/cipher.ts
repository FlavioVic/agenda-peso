import { randomBytes } from "node:crypto";
import type { Cipher, SealContext } from "@/application/ports";
import { decrypt, encrypt, NONCE_BYTES } from "./aes-gcm";
import type { Keyring } from "./keyring";

const authenticated = ({ table, id, version }: SealContext) => Buffer.from(`${table}:${id}:${version}`);

export function createCipher(keyring: Keyring): Cipher {
  return {
    async seal(plain, context) {
      const { id, bytes } = keyring.current;
      const sealed = encrypt(bytes, randomBytes(NONCE_BYTES), Buffer.from(plain), authenticated(context));
      return { keyId: id, data: sealed.toString("base64") };
    },

    async open({ keyId, data }, context) {
      const key = keyring.all.find(({ id }) => id === keyId);
      if (!key) throw new Error(`A chave "${keyId}" não está em ENCRYPTION_KEYS.`);
      return decrypt(key.bytes, Buffer.from(data, "base64"), authenticated(context)).toString();
    },
  };
}
