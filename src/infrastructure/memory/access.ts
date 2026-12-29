import type { AccessTokenRepository, AccountRepository, Cipher, SessionRepository } from "@/application/ports";
import type { Instant } from "@/domain/scheduling/types";
import { requireRow } from "./appointments";
import { oldestFirst } from "./order";
import type { MemoryState, SessionRow, TokenRow } from "./state";

export function createAccessTokenRepository(state: MemoryState): AccessTokenRepository {
  const isValid = (now: Instant) => (row: TokenRow) => row.revokedAt === null && row.expiresAt > now;
  const read = ({ revokedAt: _revokedAt, ...token }: TokenRow) => token;

  return {
    async add(token) {
      requireRow(state.appointments, token.appointmentId);
      state.tokens.push({ ...token, revokedAt: null });
    },
    async find(hash, now) {
      const row = state.tokens.filter(isValid(now)).find((token) => token.hash === hash);
      return row ? read(row) : null;
    },
    active: async (appointmentId, now) =>
      state.tokens
        .filter((token) => token.appointmentId === appointmentId)
        .filter(isValid(now))
        .sort(oldestFirst((token) => token.createdAt))
        .map(read),
    async revoke(hashes, at) {
      for (const token of state.tokens) {
        const reached = hashes.includes(token.hash) || (token.linkHash !== null && hashes.includes(token.linkHash));
        if (reached) token.revokedAt ??= at;
      }
    },
    async setExpiry(appointmentId, use, expiresAt) {
      for (const token of state.tokens) {
        const reached = token.appointmentId === appointmentId && token.use === use;
        if (reached && token.revokedAt === null) token.expiresAt = expiresAt;
      }
    },
  };
}

const secretContext = (field: string) => ({ table: "professionals", id: field, version: 1 });

export function createAccountRepository(state: MemoryState, cipher: Cipher): AccountRepository {
  const openSecret = (field: "totpSecret" | "pendingTotpSecret") => {
    const sealed = state.account[field];
    return sealed && cipher.open(sealed, secretContext(field));
  };
  const sealSecret = async (field: string, secret: string | null) =>
    secret === null ? null : await cipher.seal(secret, secretContext(field));

  return {
    read: async () => ({
      ...state.account,
      totpSecret: await openSecret("totpSecret"),
      pendingTotpSecret: await openSecret("pendingTotpSecret"),
    }),
    async update({ totpSecret, pendingTotpSecret, ...changes }) {
      Object.assign(state.account, changes);
      if (totpSecret !== undefined) state.account.totpSecret = await sealSecret("totpSecret", totpSecret);
      if (pendingTotpSecret !== undefined) {
        state.account.pendingTotpSecret = await sealSecret("pendingTotpSecret", pendingTotpSecret);
      }
    },
    async replaceRecoveryCodes(hashes) {
      state.recoveryCodes = hashes.map((hash) => ({ hash, usedAt: null }));
    },
    async useRecoveryCode(hash, at) {
      const code = state.recoveryCodes.find((row) => row.hash === hash && row.usedAt === null);
      if (code) code.usedAt = at;
      return code !== undefined;
    },
    countRecoveryCodes: async () => state.recoveryCodes.filter(({ usedAt }) => usedAt === null).length,
  };
}

export function createSessionRepository(state: MemoryState): SessionRepository {
  const isValid = (now: Instant) => (row: SessionRow) =>
    row.endedAt === null && row.expiresAt > now && (row.idleUntil === null || row.idleUntil > now);
  const read = ({ endedAt: _endedAt, ...session }: SessionRow) => session;
  const end = (sessions: SessionRow[], at: Instant) => sessions.forEach((session) => (session.endedAt ??= at));

  return {
    async add(session) {
      state.sessions.push({ ...session, endedAt: null });
    },
    async find(hash, now) {
      const row = state.sessions.filter(isValid(now)).find((session) => session.hash === hash);
      return row ? read(row) : null;
    },
    async touch(id, idleUntil) {
      const row = state.sessions.find((session) => session.id === id);
      if (row) row.idleUntil = idleUntil;
    },
    active: async (now) => state.sessions.filter(isValid(now)).map(read),
    async end(id, at) {
      end(
        state.sessions.filter((session) => session.id === id),
        at,
      );
    },
    async endOthers(keepId, at) {
      end(
        state.sessions.filter((session) => session.id !== keepId),
        at,
      );
    },
  };
}
