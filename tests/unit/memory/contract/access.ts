import { describe, expect, test } from "vitest";
import { at, auditEntry, book, digest, link, type OpenPractice, staffSession, uuid } from "./samples";

export function describeAccess(open: OpenPractice) {
  describe("links do paciente", () => {
    test("vencido, cancelado e desconhecido são a mesma coisa", async () => {
      const { run } = await open();
      const token = await run(async (repositories) => {
        const { id } = await book(repositories);
        const created = link(id);
        await repositories.tokens.add(created);
        return created;
      });
      const find = (hash: string, time: string) => run(({ tokens }) => tokens.find(hash, at(time)));
      expect(await find(token.hash, "11:59")).toEqual(token);
      expect(await find(token.hash, "12:00")).toBeNull();
      expect(await find(digest(), "11:59")).toBeNull();
      await run(({ tokens }) => tokens.revoke([token.hash], at("09:00")));
      expect(await find(token.hash, "11:59")).toBeNull();
    });

    test("cancelar um link derruba só os aparelhos liberados por ele", async () => {
      const { run } = await open();
      await run(async (repositories) => {
        const { id } = await book(repositories);
        const { tokens } = repositories;
        const [first, second] = [link(id), link(id, { createdAt: at("08:30"), createdBy: "notice" })];
        const unlock = (parent: string, time: string) =>
          link(id, { use: "unlock", linkHash: parent, createdAt: at(time) });
        const [fromFirst, fromSecond] = [unlock(first.hash, "08:40"), unlock(second.hash, "08:50")];
        for (const token of [first, second, fromFirst, fromSecond]) await tokens.add(token);
        const active = async () => (await tokens.active(id, at("09:00"))).map(({ hash }) => hash);
        expect(await active()).toEqual([first.hash, second.hash, fromFirst.hash, fromSecond.hash]);
        await tokens.revoke([first.hash], at("09:00"));
        expect(await active()).toEqual([second.hash, fromSecond.hash]);
      });
    });

    test("remarcar muda o vencimento só do uso pedido e não ressuscita o cancelado", async () => {
      const { run } = await open();
      await run(async (repositories) => {
        const { id } = await book(repositories);
        const { tokens } = repositories;
        const [kept, revoked] = [link(id), link(id)];
        const unlock = link(id, { use: "unlock", linkHash: kept.hash });
        for (const token of [kept, revoked, unlock]) await tokens.add(token);
        await tokens.revoke([revoked.hash], at("09:00"));
        await tokens.setExpiry(id, "link", at("18:00"));
        const found = [];
        for (const { hash } of [kept, revoked, unlock]) found.push(await tokens.find(hash, at("13:00")));
        expect(found.map((token) => token?.expiresAt ?? null)).toEqual([at("18:00"), null, null]);
      });
    });
  });

  describe("conta do nutricionista", () => {
    test("guarda só o que mudou, inclusive para nulo", async () => {
      const { run } = await open();
      const before = await run(({ account }) => account.read());
      const changes = { passwordHash: "hash", totpSecret: "JBSWY3DPEHPK3PXP", lastTotpStep: 7 };
      await run(({ account }) => account.update({ ...changes, pendingTotpSecret: "KRSXG5A" }));
      await run(({ account }) => account.update({ pendingTotpSecret: null, devicesValidFrom: at("09:00") }));
      expect(await run(({ account }) => account.read())).toEqual({
        ...before,
        ...changes,
        pendingTotpSecret: null,
        devicesValidFrom: at("09:00"),
      });
    });

    test("código de recuperação vale uma vez, mesmo com dois pedidos juntos, e só enquanto for do lote atual", async () => {
      const { run } = await open();
      const [first, second, third] = [digest(), digest(), digest()];
      const use = (hash: string) => run(({ account }) => account.useRecoveryCode(hash, at("09:00")));
      await run(({ account }) => account.replaceRecoveryCodes([first, second]));
      expect((await Promise.all([use(first), use(first), use(first)])).filter(Boolean)).toHaveLength(1);
      await run(({ account }) => account.replaceRecoveryCodes([third]));
      expect(await run(({ account }) => account.countRecoveryCodes())).toBe(1);
      expect([await use(second), await use(third), await use(third)]).toEqual([false, true, false]);
      expect(await run(({ account }) => account.countRecoveryCodes())).toBe(0);
    });

    test("sessão cai no vencimento, parada demais ou encerrada", async () => {
      const { run } = await open();
      const [idle, own, other] = [staffSession({ idleUntil: at("08:30") }), staffSession(), staffSession()];
      await run(async ({ sessions }) => {
        for (const session of [idle, own, other]) await sessions.add(session);
      });
      const find = (hash: string, time: string) => run(({ sessions }) => sessions.find(hash, at(time)));
      const active = async (time: string) => {
        const rows = await run(({ sessions }) => sessions.active(at(time)));
        return rows.map(({ id }) => id).sort();
      };
      expect(await find(idle.hash, "08:29")).toEqual(idle);
      expect(await find(idle.hash, "08:30")).toBeNull();
      expect(await active("08:30")).toEqual([own.id, other.id].sort());
      await run(({ sessions }) => sessions.touch(idle.id, at("09:00")));
      expect(await find(idle.hash, "08:45")).toEqual({ ...idle, idleUntil: at("09:00") });
      expect(await find(own.hash, "20:00")).toBeNull();

      await run(({ sessions }) => sessions.end(idle.id, at("08:50")));
      expect(await find(idle.hash, "08:50")).toBeNull();
      await run(({ sessions }) => sessions.endOthers(own.id, at("08:55")));
      expect(await active("08:55")).toEqual([own.id]);
    });
  });

  describe("trilha", () => {
    test("traz a mais nova primeiro, com o aparelho da sessão, mesmo depois de encerrada", async () => {
      const { run } = await open();
      const session = staffSession();
      const appointmentId = uuid();
      const read = auditEntry({ subject: { type: "appointment", id: appointmentId }, sessionId: session.id });
      const denied = auditEntry({ at: at("09:30"), action: "signed_in", outcome: "denied", intakeVersion: null });
      const entered = { ...denied, id: uuid(), subject: { type: "account", id: null } } as const;
      await run(async ({ audit, sessions }) => {
        await sessions.add(session);
        for (const entry of [read, denied, entered]) await audit.append(entry);
        await sessions.end(session.id, at("10:00"));
      });
      expect(await run(({ audit }) => audit.ofAppointment(appointmentId))).toEqual([read]);
      expect(await run(({ audit }) => audit.recent(2))).toEqual([
        { ...entered, device: null },
        { ...denied, device: null },
      ]);
      expect((await run(({ audit }) => audit.recent(9))).at(-1)).toEqual({ ...read, device: session.device });
    });

    test("linha gravada não é regravada", async () => {
      const { run } = await open();
      const entry = auditEntry();
      await run(({ audit }) => audit.append(entry));
      await expect(run(({ audit }) => audit.append({ ...entry, outcome: "denied" }))).rejects.toThrow();
      expect(await run(({ audit }) => audit.recent(9))).toEqual([{ ...entry, device: null }]);
    });
  });
}
