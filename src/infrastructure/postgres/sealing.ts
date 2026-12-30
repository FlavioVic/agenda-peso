import type { Cipher, SealContext } from "@/application/ports";

/** Onde cada texto cifrado mora. Ler, gravar e trocar a chave precisam concordar, senão nada mais abre. */
export const sealedAt = {
  intake: (appointmentId: string, version: number): SealContext => ({
    table: "intake_versions",
    id: appointmentId,
    version,
  }),
  summary: (appointmentId: string, version: number): SealContext => ({
    table: "intake_summaries",
    id: appointmentId,
    version,
  }),
  draft: (appointmentId: string, revision: number): SealContext => ({
    table: "intake_drafts",
    id: appointmentId,
    version: revision,
  }),
  note: (appointmentId: string, revision: number): SealContext => ({
    table: "notes",
    id: appointmentId,
    version: revision,
  }),
  agreement: (appointmentId: string, revision: number): SealContext => ({
    table: "agreements",
    id: appointmentId,
    version: revision,
  }),
  measurement: (id: string): SealContext => ({ table: "measurements", id, version: 1 }),
  // Os dois segredos moram na mesma linha; a coluna no nome impede um de passar pelo outro.
  totpSecret: (professionalId: string): SealContext => ({
    table: "professionals.totp_secret",
    id: professionalId,
    version: 1,
  }),
  pendingTotpSecret: (professionalId: string): SealContext => ({
    table: "professionals.pending_totp_secret",
    id: professionalId,
    version: 1,
  }),
};

interface SealedColumns {
  keyId: string;
  sealed: string;
}

export async function sealText(cipher: Cipher, text: string, context: SealContext): Promise<SealedColumns> {
  const { keyId, data } = await cipher.seal(text, context);
  return { keyId, sealed: data };
}

export const openText = (cipher: Cipher, { keyId, sealed }: SealedColumns, context: SealContext): Promise<string> =>
  cipher.open({ keyId, data: sealed }, context);

export const sealJson = (cipher: Cipher, value: unknown, context: SealContext): Promise<SealedColumns> =>
  sealText(cipher, JSON.stringify(value), context);

export const openJson = async <T>(cipher: Cipher, row: SealedColumns, context: SealContext): Promise<T> =>
  JSON.parse(await openText(cipher, row, context));
