import { and, eq, isNull } from "drizzle-orm";
import type { AccountRepository } from "@/application/ports";
import { professionals, recoveryCodes } from "../schema";
import { openText, sealedAt, sealText } from "../sealing";
import type { Scope } from "./scope";

export function createAccountRepository({ tx, professionalId, cipher }: Scope): AccountRepository {
  const isMine = eq(professionals.id, professionalId);

  async function open(sealed: string | null, keyId: string | null, context: ReturnType<typeof sealedAt.totpSecret>) {
    return sealed === null || keyId === null ? null : openText(cipher, { sealed, keyId }, context);
  }

  async function seal(secret: string | null, context: ReturnType<typeof sealedAt.totpSecret>) {
    return secret === null ? { sealed: null, keyId: null } : sealText(cipher, secret, context);
  }

  return {
    async read() {
      const [row] = await tx.select().from(professionals).where(isMine);
      if (!row) throw new Error("Esta conta não existe. Rode npm run db:seed.");
      return {
        // Conta que ainda não tem senha não abre com nenhuma.
        passwordHash: row.passwordHash ?? "",
        totpSecret: await open(row.totpSecret, row.totpKeyId, sealedAt.totpSecret(professionalId)),
        pendingTotpSecret: await open(
          row.pendingTotpSecret,
          row.pendingTotpKeyId,
          sealedAt.pendingTotpSecret(professionalId),
        ),
        lastTotpStep: row.lastTotpStep,
        devicesValidFrom: row.devicesValidFrom,
      };
    },

    async update({ totpSecret, pendingTotpSecret, ...changes }) {
      const row: Partial<typeof professionals.$inferInsert> = { ...changes };
      if (totpSecret !== undefined) {
        const { sealed, keyId } = await seal(totpSecret, sealedAt.totpSecret(professionalId));
        Object.assign(row, { totpSecret: sealed, totpKeyId: keyId });
      }
      if (pendingTotpSecret !== undefined) {
        const { sealed, keyId } = await seal(pendingTotpSecret, sealedAt.pendingTotpSecret(professionalId));
        Object.assign(row, { pendingTotpSecret: sealed, pendingTotpKeyId: keyId });
      }
      if (Object.keys(row).length > 0) await tx.update(professionals).set(row).where(isMine);
    },

    async replaceRecoveryCodes(hashes) {
      await tx.delete(recoveryCodes).where(eq(recoveryCodes.professionalId, professionalId));
      if (hashes.length > 0) await tx.insert(recoveryCodes).values(hashes.map((hash) => ({ professionalId, hash })));
    },

    async useRecoveryCode(hash, at) {
      const used = await tx
        .update(recoveryCodes)
        .set({ usedAt: at })
        .where(
          and(
            eq(recoveryCodes.professionalId, professionalId),
            eq(recoveryCodes.hash, hash),
            isNull(recoveryCodes.usedAt),
          ),
        )
        .returning({ hash: recoveryCodes.hash });
      return used.length > 0;
    },

    countRecoveryCodes: () =>
      tx.$count(recoveryCodes, and(eq(recoveryCodes.professionalId, professionalId), isNull(recoveryCodes.usedAt))),
  };
}
