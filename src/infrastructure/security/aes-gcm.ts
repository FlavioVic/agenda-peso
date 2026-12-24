import { createCipheriv, createDecipheriv } from "node:crypto";

export const NONCE_BYTES = 12;
const TAG_BYTES = 16;
const ALGORITHM = "aes-256-gcm";

/** Devolve nonce, marca de autenticação e corpo, nesta ordem. O nonce nunca pode se repetir com a mesma chave. */
export function encrypt(key: Buffer, nonce: Buffer, plain: Buffer, authenticated: Buffer): Buffer {
  const cipher = createCipheriv(ALGORITHM, key, nonce, { authTagLength: TAG_BYTES }).setAAD(authenticated);
  const body = Buffer.concat([cipher.update(plain), cipher.final()]);
  return Buffer.concat([nonce, cipher.getAuthTag(), body]);
}

export function decrypt(key: Buffer, sealed: Buffer, authenticated: Buffer): Buffer {
  const bodyStart = NONCE_BYTES + TAG_BYTES;
  // O tamanho fixo da marca impede que alguém a encurte para acertar por sorte.
  const decipher = createDecipheriv(ALGORITHM, key, sealed.subarray(0, NONCE_BYTES), { authTagLength: TAG_BYTES })
    .setAAD(authenticated)
    .setAuthTag(sealed.subarray(NONCE_BYTES, bodyStart));
  return Buffer.concat([decipher.update(sealed.subarray(bodyStart)), decipher.final()]);
}
