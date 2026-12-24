import { and, asc, eq, gt, inArray, isNull, or } from "drizzle-orm";
import type { AccessTokenRepository } from "@/application/ports";
import type { Instant } from "@/domain/scheduling/types";
import { accessTokens } from "../schema";
import type { Scope } from "./scope";

const fields = {
  hash: accessTokens.hash,
  appointmentId: accessTokens.appointmentId,
  use: accessTokens.use,
  linkHash: accessTokens.linkHash,
  createdBy: accessTokens.createdBy,
  createdAt: accessTokens.createdAt,
  expiresAt: accessTokens.expiresAt,
};

export function createAccessTokenRepository({ tx, professionalId }: Scope): AccessTokenRepository {
  const isLive = and(eq(accessTokens.professionalId, professionalId), isNull(accessTokens.revokedAt));
  const isValid = (now: Instant) => and(isLive, gt(accessTokens.expiresAt, now));

  return {
    async add(token) {
      await tx.insert(accessTokens).values({ ...token, professionalId });
    },

    async find(hash, now) {
      const [token] = await tx
        .select(fields)
        .from(accessTokens)
        .where(and(isValid(now), eq(accessTokens.hash, hash)));
      return token ?? null;
    },

    active: (appointmentId, now) =>
      tx
        .select(fields)
        .from(accessTokens)
        .where(and(isValid(now), eq(accessTokens.appointmentId, appointmentId)))
        .orderBy(asc(accessTokens.createdAt), asc(accessTokens.insertionOrder)),

    async revoke(hashes, at) {
      if (hashes.length === 0) return;
      await tx
        .update(accessTokens)
        .set({ revokedAt: at })
        .where(and(isLive, or(inArray(accessTokens.hash, hashes), inArray(accessTokens.linkHash, hashes))));
    },

    async setExpiry(appointmentId, use, expiresAt) {
      await tx
        .update(accessTokens)
        .set({ expiresAt })
        .where(and(isLive, eq(accessTokens.appointmentId, appointmentId), eq(accessTokens.use, use)));
    },
  };
}
