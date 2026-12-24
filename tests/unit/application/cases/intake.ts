import { beforeEach, describe, expect, it } from "vitest";
import { openPrivateLink } from "@/application/patient-use-cases";
import { InvalidRequest, TooManyRequests } from "@/application/shared/request";
import { responsibleOf } from "@/application/shared/responsible";
import { CONSENT_VERSION, consentText } from "@/content/consent";
import { addDays, instantOf } from "@/domain/scheduling/time";
import { accept, ANSWERS, book, send, valueOf } from "../steps";
import { at, MONDAY, type OpenWorld, settings, type World } from "../world";

export function intakeCases(open: OpenWorld) {
  let world: World;
  beforeEach(async () => {
    world = await open();
  });

  const draft = (revision: number, change = {}) => ({
    answers: { ...ANSWERS, ...change },
    screenId: "birth" as const,
    revision,
  });
  const draftOf = (id: string) => world.read(({ drafts }) => drafts.find(id));
  const versionsOf = (id: string) => world.read(({ intakes }) => intakes.ofAppointment(id));

  async function onTwoDevices() {
    const first = await book(world);
    const second = world.patient("tablet");
    await openPrivateLink(world.deps, second.session)(first.token);
    valueOf(await second.gateway.unlockAnswers("0001"));
    await accept(first.gateway);
    return { ...first, second: second.gateway };
  }

  describe("aceite", () => {
    it("guarda versão, hora, modo e o hash do texto que a pessoa leu, com o nome de quem responde", async () => {
      const { gateway, id } = await book(world);
      expect(valueOf(await gateway.intake()).consent).toEqual({ version: CONSENT_VERSION, acceptedAt: null });
      const { acceptedAt } = await accept(gateway);
      expect(acceptedAt).toBe(world.clock.now());
      const textHash = await world.deps.tokens.hash(consentText(responsibleOf(settings.practice)));
      expect(await world.read(({ consents }) => consents.latest(id))).toEqual({
        appointmentId: id,
        version: CONSENT_VERSION,
        textHash,
        mode: "in_person",
        acceptedAt,
      });
    });

    it("de novo devolve a data do primeiro sim", async () => {
      const { gateway } = await book(world);
      const first = await accept(gateway);
      world.clock.advance(5);
      expect(await gateway.acceptConsent(CONSENT_VERSION)).toEqual({ ok: true, value: first });
      expect(valueOf(await gateway.intake()).consent.acceptedAt).toBe(first.acceptedAt);
    });

    it("de um texto que já mudou é `stale_version`, e o aceite antigo não vale para o texto novo", async () => {
      const { gateway, id } = await book(world);
      expect(await gateway.acceptConsent("2020-01-01")).toEqual({ ok: false, error: "stale_version" });
      const old = { appointmentId: id, version: "2020-01-01", textHash: "0".repeat(64), mode: "in_person" as const };
      await world.read(({ consents }) => consents.add({ ...old, acceptedAt: world.clock.now() }));
      expect(valueOf(await gateway.intake()).consent.acceptedAt).toBeNull();
      expect(await gateway.saveDraft(draft(0))).toEqual({ ok: false, error: "consent_missing" });
    });

    it("sem link ou sem os 4 números, está fechado", async () => {
      const { token } = await book(world);
      const stranger = world.patient("curioso");
      expect(await stranger.gateway.acceptConsent(CONSENT_VERSION)).toEqual({ ok: false, error: "closed" });
      await openPrivateLink(world.deps, stranger.session)(token);
      expect(await stranger.gateway.acceptConsent(CONSENT_VERSION)).toEqual({ ok: false, error: "closed" });
      expect(await stranger.gateway.saveDraft(draft(0))).toEqual({ ok: false, error: "closed" });
      expect(await stranger.gateway.submitIntake({ answers: ANSWERS, revision: 0 })).toEqual({
        ok: false,
        error: "closed",
      });
    });
  });

  describe("rascunho", () => {
    it("sem aceite é recusado e nada é gravado", async () => {
      const { gateway, id } = await book(world);
      expect(await gateway.saveDraft(draft(0))).toEqual({ ok: false, error: "consent_missing" });
      expect(await draftOf(id)).toBeNull();
    });

    it("volta de onde parou, em outro aparelho também", async () => {
      const { gateway, second } = await onTwoDevices();
      const saved = valueOf(await gateway.saveDraft(draft(0)));
      expect(saved).toEqual({ revision: 1, savedAt: world.clock.now() });
      expect(valueOf(await second.intake())).toMatchObject({
        answers: ANSWERS,
        screenId: "birth",
        revision: 1,
        status: "draft",
        editableUntil: instantOf({ day: MONDAY, start: at(10) }),
        responsible: { professionalName: "Helena Prado" },
      });
      expect(await gateway.appointment()).toMatchObject({ intake: "draft" });
    });

    it("dois aparelhos na mesma revisão: um grava, o outro recebe `conflict` e não apaga nada", async () => {
      const { gateway, second, id } = await onTwoDevices();
      valueOf(await gateway.saveDraft(draft(0, { message: "do celular" })));
      expect(await second.saveDraft(draft(0, { message: "do tablet" }))).toEqual({ ok: false, error: "conflict" });
      expect((await draftOf(id))!.answers.message).toBe("do celular");
      valueOf(await second.saveDraft(draft(1, { message: "do tablet" })));
      expect(await gateway.saveDraft(draft(1, { message: "outra" }))).toEqual({ ok: false, error: "conflict" });
    });

    it("a mesma gravação outra vez, com a resposta perdida, não é conflito", async () => {
      const { gateway } = await book(world);
      await accept(gateway);
      const first = await gateway.saveDraft(draft(0));
      expect(await gateway.saveDraft(draft(0))).toEqual(first);
    });

    it("guarda limpo: sem pergunta desconhecida nem resposta que perdeu a condição", async () => {
      const { gateway, id } = await book(world);
      await accept(gateway);
      valueOf(await gateway.saveDraft(draft(0, { cpf: "000", medications: "Losartana", weight: "80" })));
      expect((await draftOf(id))!.answers).toEqual(ANSWERS);
      const { revision } = valueOf(await gateway.intake());
      valueOf(await gateway.submitIntake({ answers: { ...ANSWERS, cpf: "000" }, revision }));
      expect((await versionsOf(id))[0]!.answers).toEqual(ANSWERS);
    });

    it("tela que não existe é pedido torto; gravar sem parar espera um pouco", async () => {
      const { gateway } = await book(world);
      await accept(gateway);
      const wrong = { ...draft(0), screenId: "bowel" as "birth" };
      await expect(gateway.saveDraft(wrong)).rejects.toBeInstanceOf(InvalidRequest);
      let revision = 0;
      for (let index = 0; index < 60; index++) {
        ({ revision } = valueOf(await gateway.saveDraft(draft(revision, { message: `${index}` }))));
      }
      await expect(gateway.saveDraft(draft(revision))).rejects.toBeInstanceOf(TooManyRequests);
    });
  });

  describe("enviar", () => {
    it("vira a versão 1, apaga o rascunho e continua legível para corrigir", async () => {
      const { gateway, id } = await book(world);
      await accept(gateway);
      const { revision } = valueOf(await gateway.saveDraft(draft(0)));
      expect(await gateway.submitIntake({ answers: ANSWERS, revision })).toEqual({ ok: true, value: { version: 1 } });
      expect(await draftOf(id)).toBeNull();
      expect(await gateway.appointment()).toMatchObject({ intake: "sent" });
      expect(valueOf(await gateway.intake())).toMatchObject({ answers: ANSWERS, screenId: null, status: "sent" });
      expect(await versionsOf(id)).toMatchObject([{ version: 1, consentVersion: CONSENT_VERSION }]);
    });

    it("sem aceite ou incompleta, diz por quê", async () => {
      const { gateway, id } = await book(world);
      expect(await gateway.submitIntake({ answers: ANSWERS, revision: 0 })).toEqual({
        ok: false,
        error: "consent_missing",
      });
      await accept(gateway);
      const { goals: _goals, ...incomplete } = ANSWERS;
      expect(await gateway.submitIntake({ answers: incomplete, revision: 0 })).toEqual({
        ok: false,
        error: "invalid",
        fieldId: "goals",
      });
      expect(await versionsOf(id)).toEqual([]);
    });

    it.each(["medications", "morning", "lunch", "afternoon", "evening", "message"] as const)(
      "mil letras cabem em %s, e mil e uma são `invalid`",
      async (fieldId) => {
        const { gateway } = await book(world);
        await accept(gateway);
        const written = (length: number) => ({ ...ANSWERS, takesMedication: "yes", [fieldId]: "a".repeat(length) });
        const refused = await gateway.submitIntake({ answers: written(1001), revision: 0 });
        expect(refused).toEqual({ ok: false, error: "invalid", fieldId });
        expect(await gateway.submitIntake({ answers: written(1000), revision: 0 })).toMatchObject({ ok: true });
      },
    );

    it("corrigir cria a versão 2 e guarda a 1", async () => {
      const { gateway, id } = await book(world);
      expect(await send(gateway)).toEqual({ version: 1 });
      world.clock.advance(60);
      expect(await send(gateway, { ...ANSWERS, sleep: "poor" })).toEqual({ version: 2 });
      const versions = await versionsOf(id);
      expect(versions.map(({ version, answers }) => [version, answers.sleep])).toEqual([
        [2, "poor"],
        [1, undefined],
      ]);
    });

    it("mandar o mesmo de novo não cria versão, mesmo com a revisão de antes", async () => {
      const { gateway, id } = await book(world);
      await send(gateway);
      expect(await gateway.submitIntake({ answers: ANSWERS, revision: 0 })).toEqual({
        ok: true,
        value: { version: 1 },
      });
      expect(await send(gateway)).toEqual({ version: 1 });
      expect(await versionsOf(id)).toHaveLength(1);
    });

    it("reabrir o que foi mandado e só olhar não vira rascunho", async () => {
      const { gateway, id } = await book(world);
      await send(gateway);
      const { revision } = valueOf(await gateway.intake());
      expect(valueOf(await gateway.saveDraft(draft(revision))).revision).toBe(revision);
      expect(await draftOf(id)).toBeNull();
    });

    it("dois aparelhos corrigindo: o que ficou para trás recebe `conflict`, no rascunho e no envio", async () => {
      const { gateway, second, id } = await onTwoDevices();
      await send(gateway);
      const { revision } = valueOf(await second.intake());
      valueOf(await gateway.submitIntake({ answers: { ...ANSWERS, sleep: "poor" }, revision }));
      const late = { ...ANSWERS, sleep: "good" };
      expect(await second.submitIntake({ answers: late, revision })).toEqual({ ok: false, error: "conflict" });
      expect(await second.saveDraft(draft(revision, { sleep: "good" }))).toEqual({ ok: false, error: "conflict" });
      expect(await versionsOf(id)).toHaveLength(2);
    });

    it("dois envios ao mesmo tempo: uma versão 1, e ninguém recebe erro inesperado", async () => {
      const { gateway, second, id } = await onTwoDevices();
      const results = await Promise.all([
        gateway.submitIntake({ answers: { ...ANSWERS, sleep: "poor" }, revision: 0 }),
        second.submitIntake({ answers: { ...ANSWERS, sleep: "good" }, revision: 0 }),
      ]);
      expect(results.map((result) => (result.ok ? "ok" : result.error)).sort()).toEqual(["conflict", "ok"]);
      expect(await versionsOf(id)).toHaveLength(1);
    });
  });

  describe("quando fecha", () => {
    const attempts = [
      ["ler", ({ gateway }: Opened) => gateway.intake()],
      ["aceitar", ({ gateway }: Opened) => gateway.acceptConsent(CONSENT_VERSION)],
      ["salvar", ({ gateway }: Opened) => gateway.saveDraft(draft(0, { sleep: "poor" }))],
      ["enviar", ({ gateway }: Opened) => gateway.submitIntake({ answers: ANSWERS, revision: 0 })],
    ] as const;
    type Opened = Awaited<ReturnType<typeof book>>;

    it.each(attempts)("%s na hora de começar é `closed`; um milissegundo antes, não", async (_name, attempt) => {
      const opened = await book(world);
      await accept(opened.gateway);
      const start = instantOf({ day: MONDAY, start: at(10) });
      world.clock.set(start);
      expect(await attempt(opened)).toEqual({ ok: false, error: "closed" });
      world.clock.set(new Date(Date.parse(start) - 1).toISOString());
      expect(await attempt(opened)).toMatchObject({ ok: true });
    });

    it("cancelada fecha; remarcada pelo consultório, reabre com o que já tinha", async () => {
      const { gateway, id } = await book(world);
      await accept(gateway);
      valueOf(await gateway.saveDraft(draft(0)));
      const staff = await world.staff();
      valueOf(await staff.gateway.setStatus(id, "cancelled"));
      expect(await gateway.intake()).toEqual({ ok: false, error: "closed" });
      valueOf(await staff.gateway.reschedule(id, { day: addDays(MONDAY, 1), start: at(9) }));
      expect(valueOf(await gateway.intake())).toMatchObject({ answers: ANSWERS, revision: 1 });
    });

    it("sem link é `not_found`", async () => {
      expect(await world.patient().gateway.intake()).toEqual({ ok: false, error: "not_found" });
    });
  });
}
