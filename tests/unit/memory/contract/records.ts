import { describe, expect, test } from "vitest";
import type { Draft, IntakeVersion, Measurement, NoteRepository } from "@/application/ports";
import { appointment, at, book, change, DAY, digest, NEXT_DAY, type OpenPractice, patient, uuid } from "./samples";

const answers = { goals: ["energy", "food_peace"], otherGoal: "Montar marmita à noite, sem “dieta”" };

export function describeRecords(open: OpenPractice) {
  describe("cadastros", () => {
    test("a mesma chave devolve o mesmo cadastro, mesmo com pedidos juntos", async () => {
      const { run } = await open();
      const twins = Array.from({ length: 8 }, () => patient());
      const found = await Promise.all(twins.map((twin) => run(({ patients }) => patients.findOrAdd(twin))));
      expect(new Set(found.map(({ id }) => id)).size).toBe(1);
    });

    test("corrige nome e número, e recusa a chave de outro cadastro", async () => {
      const { run } = await open();
      const [ana, rui] = [patient(), patient("Rui Tavares", "11900000002")];
      await run(async ({ patients }) => {
        await patients.findOrAdd(ana);
        await patients.findOrAdd(rui);
      });
      const fixed = { id: ana.id, name: "Ana Prates", phone: "11900000003", key: "11900000003:ana prates" };
      expect((await run(({ patients }) => patients.update(fixed))).ok).toBe(true);
      expect((await run(({ patients }) => patients.update(fixed))).ok).toBe(true);
      expect(await run(({ patients }) => patients.update({ ...rui, id: ana.id }))).toEqual({
        ok: false,
        error: "already_exists",
        existingId: rui.id,
      });
      const { key: _key, ...record } = fixed;
      expect(await run(({ patients }) => patients.find(ana.id))).toEqual(record);
    });

    test("acha por parte do nome ou do número, com a próxima e a última", async () => {
      const { run } = await open();
      const ana = patient();
      const lia = patient("Lia Prado");
      const booked = await run(async (repositories) => {
        const past = await book(repositories, { day: "2027-03-01" }, ana);
        await repositories.appointments.setStatus(past.id, "completed", change("09:00", "professional"));
        const missed = await book(repositories, { day: "2027-03-08" }, ana);
        await repositories.appointments.setStatus(missed.id, "no_show", change("09:00", "professional"));
        await repositories.patients.findOrAdd(lia);
        await repositories.patients.findOrAdd(patient("Rui Tavares", "11900000002"));
        return book(repositories, { day: NEXT_DAY }, ana);
      });
      const search = (text: string) => run(({ patients }) => patients.search(text, { day: DAY, start: 0 }));
      const { id, name, phone } = ana;
      expect(await search("ana")).toEqual([
        {
          id,
          name,
          phone,
          next: { appointmentId: booked.id, day: NEXT_DAY, start: 600 },
          lastVisit: "2027-03-01",
          calledAt: null,
        },
      ]);
      await run(({ patients }) => patients.noteCall(id, at("10:00")));
      expect(await run(({ patients }) => patients.lastCall(id))).toBe(at("10:00"));
      expect(await run(({ patients }) => patients.lastCall(lia.id))).toBeNull();
      expect(await search("ana")).toMatchObject([{ calledAt: at("10:00") }]);
      expect((await search("0001")).map((found) => found.name).sort()).toEqual(["Ana Prado", "Lia Prado"]);
      expect(await search("")).toHaveLength(3);
      expect(await search("ninguem")).toEqual([]);
      const sharing = await run(({ patients }) => patients.samePhone(phone));
      expect(sharing.map((found) => found.id).sort()).toEqual([ana.id, lia.id].sort());
    });
  });

  describe("anamnese", () => {
    const version = (appointmentId: string, number: number, time: string): IntakeVersion => ({
      appointmentId,
      version: number,
      answers: { ...answers, message: `versão ${number}` },
      consentVersion: "2026-12-24",
      submittedAt: at(time),
    });

    test("versão enviada não muda, e número repetido é recusado", async () => {
      const { run } = await open();
      const { id, patientId } = await run((repositories) => book(repositories));
      const [first, second] = [version(id, 1, "09:00"), version(id, 2, "10:00")];
      expect((await run(({ intakes }) => intakes.append(first))).ok).toBe(true);
      expect((await run(({ intakes }) => intakes.append(second))).ok).toBe(true);
      expect(await run(({ intakes }) => intakes.append({ ...second, answers: {} }))).toMatchObject({
        ok: false,
        error: "conflict",
      });
      expect(await run(({ intakes }) => intakes.ofAppointment(id))).toEqual([second, first]);
      expect((await run(({ appointments }) => appointments.find(id)))?.intake).toBe("sent");

      const other = await run(async ({ appointments, intakes }) => {
        const next = appointment(patientId, { day: NEXT_DAY });
        await appointments.add(next, change("11:00"));
        await intakes.append(version(next.id, 1, "12:00"));
        return next.id;
      });
      const all = await run(({ intakes }) => intakes.ofPatient(patientId));
      expect(all.map((item) => [item.appointmentId, item.version])).toEqual([
        [other, 1],
        [id, 2],
        [id, 1],
      ]);
      expect(await run(({ intakes }) => intakes.correctedSince(at("10:00")))).toEqual([
        { appointmentId: id, version: 2, submittedAt: at("10:00") },
      ]);
      expect(await run(({ intakes }) => intakes.correctedSince(at("10:01")))).toEqual([]);
    });

    test("resumo é de uma versão, o segundo é ignorado, e falta só a quem aceitou o texto que fala dele", async () => {
      const { run } = await open();
      const SINCE = "2026-12-29";
      const [far, near, old] = await run(async (repositories) => {
        const visits = [
          await book(repositories, { day: NEXT_DAY }),
          await book(repositories),
          await book(repositories, { start: 700, end: 760 }),
        ];
        for (const [index, { id }] of visits.entries()) {
          const consentVersion = index === 2 ? "2026-12-24" : SINCE;
          await repositories.intakes.append({ ...version(id, 1, "09:00"), consentVersion });
        }
        return visits.map(({ id }) => id);
      });
      const waiting = async () =>
        (await run(({ intakes }) => intakes.withoutSummary({ from: DAY, consentedSince: SINCE }))).map(
          ({ appointmentId }) => appointmentId,
        );
      expect(await waiting()).toEqual([near, far]);
      const write = (appointmentId: string, overview: string) =>
        run(({ intakes }) =>
          intakes.addSummary({
            appointmentId,
            version: 1,
            summary: { overview, points: [], questions: [] },
            createdAt: at("09:30"),
          }),
        );
      await write(near!, "primeiro");
      await write(near!, "segundo");
      expect((await run(({ intakes }) => intakes.summaryOf(near!, 1)))?.summary.overview).toBe("primeiro");
      expect(await run(({ intakes }) => intakes.summaryOf(old!, 1))).toBeNull();
      expect(await waiting()).toEqual([far]);
      await run(({ intakes }) => intakes.append({ ...version(near!, 2, "10:00"), consentVersion: SINCE }));
      expect(await waiting()).toEqual([near, far]);
    });

    test("rascunho só avança uma revisão por vez, com dois aparelhos juntos", async () => {
      const { run } = await open();
      const { id } = await run((repositories) => book(repositories));
      const draft = (revision: number, changes: Partial<Draft> = {}): Draft => {
        return { appointmentId: id, answers, screenId: "birth", revision, savedAt: at("09:00"), ...changes };
      };
      const save = (item: Draft) => run(({ drafts }) => drafts.save(item));
      expect((await save(draft(1))).ok).toBe(true);
      expect((await run(({ appointments }) => appointments.find(id)))?.intake).toBe("draft");
      const race = await Promise.all([save(draft(2, { screenId: "sleep" })), save(draft(2, { screenId: "day" }))]);
      expect(race.map((result) => result.ok).sort()).toEqual([false, true]);
      expect(race).toContainEqual(expect.objectContaining({ ok: false, error: "conflict" }));
      expect(await save(draft(9))).toMatchObject({ ok: false, error: "conflict" });
      expect(await run(({ drafts }) => drafts.find(id))).toMatchObject({ revision: 2, answers });

      await run(({ drafts }) => drafts.remove(id));
      expect(await run(({ drafts }) => drafts.find(id))).toBeNull();
      expect((await run(({ appointments }) => appointments.find(id)))?.intake).toBe("not_started");
      expect((await save(draft(1))).ok).toBe(true);
    });

    test("aceite repetido vale a primeira data, e o último é o do texto mais novo", async () => {
      const { run } = await open();
      const { id } = await run((repositories) => book(repositories));
      const consent = {
        appointmentId: id,
        version: "1",
        textHash: digest(),
        mode: "online",
        acceptedAt: at("09:00"),
      } as const;
      expect(await run(({ consents }) => consents.latest(id))).toBeNull();
      await run(({ consents }) => consents.add(consent));
      await run(({ consents }) => consents.add({ ...consent, acceptedAt: at("10:00") }));
      expect(await run(({ consents }) => consents.latest(id))).toEqual(consent);
      const updated = { ...consent, version: "2", acceptedAt: at("11:00") };
      await run(({ consents }) => consents.add(updated));
      expect(await run(({ consents }) => consents.latest(id))).toEqual(updated);
    });
  });

  describe("prontuário", () => {
    test.each(["notes", "agreements"] as const)("%s só grava por cima da revisão anterior", async (place) => {
      const { run: runAll } = await open();
      const { id, patientId } = await runAll((repositories) => book(repositories));
      const run = <T>(work: (each: { notes: NoteRepository }) => Promise<T>) =>
        runAll((repositories) => work({ notes: repositories[place] }));
      const note = (revision: number, text: string) => ({ appointmentId: id, text, revision, savedAt: at("09:00") });
      expect((await run(({ notes }) => notes.save(note(1, "Dorme mal")))).ok).toBe(true);
      expect(await run(({ notes }) => notes.save(note(1, "Outra")))).toMatchObject({ ok: false, error: "conflict" });
      expect((await run(({ notes }) => notes.save(note(2, "")))).ok).toBe(true);
      expect(await run(({ notes }) => notes.find(id))).toEqual(note(2, ""));
      expect(await run(({ notes }) => notes.ofPatient(patientId))).toEqual([note(2, "")]);
      expect(await run(({ notes }) => notes.find(uuid()))).toBeNull();
      // Uma lista não enxerga a outra.
      const other = place === "notes" ? "agreements" : "notes";
      expect(await runAll((repositories) => repositories[other].find(id))).toBeNull();
    });

    test("a mesma tentativa de medidas troca as linhas dela, e não as das outras", async () => {
      const { run } = await open();
      const { id: patientId } = await run(({ patients }) => patients.findOrAdd(patient()));
      const weight = (value: number): Measurement => {
        return { id: uuid(), patientId, measureId: "weight", day: DAY, value, method: null };
      };
      const [other, first, second] = [weight(70), weight(71), weight(72)];
      const key = uuid();
      await run(({ measurements }) => measurements.add([other], uuid()));
      await run(({ measurements }) => measurements.add([first], key));
      await run(({ measurements }) => measurements.add([second], key));
      const kept = await run(({ measurements }) => measurements.ofPatient(patientId));
      expect(kept.map(({ value }) => value).sort()).toEqual([70, 72]);
    });

    test("medidas entram juntas, saem da mais velha para a mais nova e se apagam uma a uma", async () => {
      const { run } = await open();
      const { id: patientId } = await run(({ patients }) => patients.findOrAdd(patient()));
      const measure = (day: string, measureId: string, value: number, method: string | null = null): Measurement => {
        return { id: uuid(), patientId, measureId, day, value, method };
      };
      const newer = [measure(DAY, "weight", 71.4), measure(DAY, "bodyFat", 28.9, "Bioimpedância")];
      const older = measure("2027-02-01", "weight", 73.05);
      await run(({ measurements }) => measurements.add(newer, uuid()));
      await run(({ measurements }) => measurements.add([older], uuid()));
      expect(await run(({ measurements }) => measurements.ofPatient(patientId))).toEqual([older, ...newer]);
      expect(await run(({ measurements }) => measurements.find(newer[1]!.id))).toEqual(newer[1]);
      await run(({ measurements }) => measurements.remove(newer[0]!.id));
      expect(await run(({ measurements }) => measurements.find(newer[0]!.id))).toBeNull();
      expect(await run(({ measurements }) => measurements.ofPatient(patientId))).toEqual([older, newer[1]]);
    });
  });
}
