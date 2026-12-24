import type { Cipher, SealContext } from "@/application/ports";
import { type Bytes, encodeText, fromBase64, randomBytes, toBase64 } from "./bytes";
import type { TextSlot } from "./text-slot";

const KEY_ID = "local";
const IV_LENGTH = 12;

/**
 * AES-256-GCM, igual ao do servidor. A diferença é a chave: aqui ela nasce no aparelho e mora ao lado dos dados,
 * o que serve para dado fictício e para mais nada.
 */
export function createLocalCipher(slot: TextSlot): Cipher {
  const loadKey = (): Promise<CryptoKey> => {
    const saved = slot.read();
    const bytes = saved ? fromBase64(saved) : randomBytes(32);
    if (!saved) slot.write(toBase64(bytes));
    return crypto.subtle.importKey("raw", bytes, "AES-GCM", false, ["encrypt", "decrypt"]);
  };

  const algorithm = (iv: Bytes, { table, id, version }: SealContext) => ({
    name: "AES-GCM",
    iv,
    additionalData: encodeText(`${table}:${id}:${version}`),
  });

  return {
    async seal(plain, context) {
      const iv = randomBytes(IV_LENGTH);
      const sealed = await crypto.subtle.encrypt(algorithm(iv, context), await loadKey(), encodeText(plain));
      return { keyId: KEY_ID, data: toBase64(new Uint8Array([...iv, ...new Uint8Array(sealed)])) };
    },
    async open({ data }, context) {
      const bytes = fromBase64(data);
      const plain = await crypto.subtle.decrypt(
        algorithm(bytes.slice(0, IV_LENGTH), context),
        await loadKey(),
        bytes.slice(IV_LENGTH),
      );
      return new TextDecoder().decode(plain);
    },
  };
}
