import { randomBytes } from "node:crypto";
import { decrypt, encrypt, NONCE_BYTES } from "@/infrastructure/security/aes-gcm";

const KEY = "BACKUP_KEY";
const HEX_KEY = /^[0-9a-f]{64}$/i;
/** Diz o que o arquivo é e em que versão, e entra na conferência: trocado, o arquivo não abre. */
const HEADER = Buffer.from("agenda-peso copia 1\n");

export class BackupError extends Error {
  override readonly name = "BackupError";
}

/** Tem chave própria: quem levar a cópia e a chave dela ainda não lê as respostas, que têm outra. */
export function parseBackupKey(text: string | undefined, encryptionKeys: string | undefined): Buffer {
  if (!text) throw new BackupError(`Falta ${KEY}. O .env.example diz o que é.`);
  if (!HEX_KEY.test(text)) throw new BackupError(`${KEY} precisa ter 64 letras hexadecimais.`);
  if (encryptionKeys?.toLowerCase().includes(text.toLowerCase())) {
    throw new BackupError(`${KEY} não pode ser a mesma chave das respostas.`);
  }
  return Buffer.from(text, "hex");
}

export const sealBackup = (key: Buffer, dump: Buffer): Buffer =>
  Buffer.concat([HEADER, encrypt(key, randomBytes(NONCE_BYTES), dump, HEADER)]);

export function openBackup(key: Buffer, file: Buffer): Buffer {
  if (!file.subarray(0, HEADER.length).equals(HEADER)) throw new BackupError("Este arquivo não é uma cópia daqui.");
  try {
    return decrypt(key, file.subarray(HEADER.length), HEADER);
  } catch {
    throw new BackupError(`A cópia não abriu: a ${KEY} é outra, ou o arquivo está estragado.`);
  }
}
