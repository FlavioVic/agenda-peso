import { beforeEach, describe, expect, it } from "vitest";
import type { StaffGateway } from "@/application/contracts";
import type { ArchivedFile, RecordDocumentInput } from "@/application/ports";
import { InvalidRequest } from "@/application/shared/request";
import { createPatientCopy } from "@/application/staff-use-cases";
import { PATIENT_NOTICE_KINDS } from "@/domain/notices/types";
import { addDays } from "@/domain/scheduling/time";
import { accept, book, CAIO, LIA, newKey, NOBODY, send, staffBooking, valueOf } from "../steps";
import { at, MONDAY, type OpenWorld, TODAY, type World } from "../world";

const names = { record: "ficha", data: "dados", unsent: "rascunhos", intake: ({ day }: { day: string }) => day };

/** O que se faz com uma ficha inteira. */
export function wholeRecordCases(open: OpenWorld) {
  let world: World;
  let staff: StaffGateway;
  beforeEach(async () => {
    world = await open();
    staff = (await world.staff()).gateway;
  });

  const idOf = async (query: string) => (await staff.patients(query))[0]!.id;
  const trail = async () =>
    (await world.read(({ audit }) => audit.recent(20))).map(({ action, outcome }) => `${action} ${outcome}`);
  const measure = (patientId: string, value: number) =>
    staff.addMeasurements(patientId, {
      day: TODAY,
      values: [{ measureId: "weight", value }],
      method: null,
      idempotencyKey: newKey(),
    });

  describe("apagar", () => {
    it("quem só marcou sai inteiro, a hora fica livre e a consulta antiga não volta a valer", async () => {
      const { id, gateway } = await book(world);
      await send(gateway);
      const patientId = await idOf("lia");
      expect((await staff.patient(patientId))!.keeping).toEqual({ status: "free" });
      expect(await staff.erasePatient(patientId)).toEqual({ ok: true, value: null });

      expect(await staff.patients("")).toEqual([]);
      expect(await staff.patient(patientId)).toBeNull();
      expect(await gateway.appointment()).toBeNull();
      expect(await staff.erasePatient(patientId)).toEqual({ ok: false, error: "not_found" });
      expect(await trail()).toContain("patient_erased ok");

      const slot = { day: addDays(MONDAY, 1), start: at(9) };
      expect(await staff.reschedule(id, slot)).toEqual({ ok: false, error: "not_found" });
      await expect(staff.renewPrivateLink(id)).rejects.toBeInstanceOf(InvalidRequest);
      await expect(staff.saveNote(id, { text: "Ligou", revision: 0 })).rejects.toBeInstanceOf(InvalidRequest);
      for (const kind of PATIENT_NOTICE_KINDS)
        expect(await staff.prepareMessage(id, kind), kind).toEqual({ ok: false, error: "not_found" });
      expect(await staff.visit(id)).toMatchObject({
        appointment: { status: "cancelled", patient: { name: "Cadastro apagado", phone: "" } },
        report: null,
        note: { text: "", revision: 0 },
      });
      expect((await staff.week(MONDAY)).days.flatMap(({ items }) => items)).toEqual([]);
      // Quem volta é uma pessoa nova.
      await book(world, {}, "outro");
      expect(await idOf("lia")).not.toBe(patientId);
    });

    it("com prontuário não sai, a ficha diz até quando, e a recusa fica na trilha", async () => {
      const { id } = await book(world);
      const patientId = await idOf("lia");
      world.clock.setTo(MONDAY, at(11));
      expect((await staff.patient(patientId))!.keeping).toEqual({ status: "unresolved_visit" });
      expect(await staff.erasePatient(patientId)).toEqual({ ok: false, error: "unresolved_visit" });
      valueOf(await staff.setStatus(id, "completed"));
      const until = `${Number(MONDAY.slice(0, 4)) + 20}${MONDAY.slice(4)}`;
      expect((await staff.patient(patientId))!.keeping).toEqual({ status: "kept_record", until });
      expect(await staff.erasePatient(patientId)).toEqual({ ok: false, error: "kept_record" });
      expect(await staff.patients("lia")).toHaveLength(1);
      expect((await trail()).filter((line) => line === "patient_erased denied")).toHaveLength(2);
    });
  });

  describe("juntar", () => {
    const LIA_AGAIN = { ...LIA, name: "Lia M." };

    it("consultas, respostas e medidas vêm para uma ficha só, e quem marca com o nome antigo cai nela", async () => {
      const first = await book(world);
      await send(first.gateway);
      const second = await book(world, { ...LIA_AGAIN, day: addDays(MONDAY, 1) }, "outro");
      const [kept, other] = [await idOf("moreira"), await idOf("lia m.")];
      valueOf(await measure(other, 70));
      expect(await staff.joinPatients(kept, other)).toEqual({ ok: true, value: null });

      expect((await staff.patients("")).map(({ id }) => id)).toEqual([kept]);
      expect(await staff.patient(other)).toBeNull();
      const view = (await staff.patient(kept))!;
      expect(view).toMatchObject({ name: LIA.name, joined: [{ id: other, name: "Lia M." }], samePhone: [] });
      expect(view.next!.id).toBe(first.id);
      expect(view.visits.map(({ appointment }) => appointment.id)).toEqual([second.id]);
      expect(view.measures[0]!.points).toMatchObject([{ value: 70 }]);
      // O link de cada consulta continua abrindo.
      expect(await second.gateway.appointment()).not.toBeNull();

      await book(world, { ...LIA_AGAIN, day: addDays(MONDAY, 2) }, "terceiro");
      expect(await staff.patients("")).toHaveLength(1);
      expect((await staff.patient(kept))!.visits).toHaveLength(2);
    });

    it("separar devolve cada coisa para a sua ficha", async () => {
      const first = await book(world);
      const second = await book(world, { ...LIA_AGAIN, day: addDays(MONDAY, 1) }, "outro");
      const [kept, other] = [await idOf("moreira"), await idOf("lia m.")];
      valueOf(await measure(other, 70));
      valueOf(await measure(kept, 60));
      valueOf(await staff.joinPatients(kept, other));
      expect(await staff.separatePatient(kept, other)).toEqual({ ok: true, value: null });

      expect(await staff.patient(kept)).toMatchObject({ next: { id: first.id }, visits: [], joined: [] });
      expect(await staff.patient(other)).toMatchObject({ name: "Lia M.", next: { id: second.id }, visits: [] });
      expect((await staff.patient(other))!.measures[0]!.points).toMatchObject([{ value: 70 }]);
      expect((await staff.patient(kept))!.measures[0]!.points).toMatchObject([{ value: 60 }]);
      expect(await staff.separatePatient(kept, other)).toEqual({ ok: false, error: "not_found" });
      expect(await trail()).toEqual(expect.arrayContaining(["patient_joined ok", "patient_separated ok"]));
    });

    it("a que ficou pode tomar o nome da outra, e uma terceira pessoa não", async () => {
      await book(world);
      await book(world, { ...LIA_AGAIN, day: addDays(MONDAY, 1) }, "outro");
      await book(world, { ...CAIO, start: at(14) }, "terceiro");
      const [kept, other, caio] = [await idOf("moreira"), await idOf("lia m."), await idOf("caio")];
      valueOf(await staff.joinPatients(kept, other));
      expect(await staff.updatePatient(caio, LIA_AGAIN)).toEqual({
        ok: false,
        error: "already_exists",
        existingId: kept,
      });
      expect(await staff.updatePatient(kept, LIA_AGAIN)).toEqual({ ok: true, value: null });
      expect(await staff.patient(kept)).toMatchObject({ name: "Lia M.", joined: [{ id: other, name: LIA.name }] });
      await book(world, { day: addDays(MONDAY, 2) }, "quarto");
      expect(await staff.patients("lia")).toHaveLength(1);
    });

    it("três fichas viram uma, e apagar leva todas", async () => {
      await book(world);
      await book(world, { ...LIA_AGAIN, day: addDays(MONDAY, 1) }, "outro");
      await book(world, { ...LIA, name: "Lilica Moreira", day: addDays(MONDAY, 2) }, "terceiro");
      const [kept, second, third] = [await idOf("moreira"), await idOf("lia m."), await idOf("lilica")];
      valueOf(await staff.joinPatients(second, third));
      valueOf(await staff.joinPatients(kept, second));
      expect((await staff.patient(kept))!.joined.map(({ id }) => id).sort()).toEqual([second, third].sort());
      valueOf(await staff.erasePatient(kept));
      expect(await staff.patients("")).toEqual([]);
      await book(world, { ...LIA, name: "Lilica Moreira", day: addDays(MONDAY, 3) }, "quarto");
      expect((await staff.patients("")).map(({ name }) => name)).toEqual(["Lilica Moreira"]);
    });

    it("com ela mesma ou com quem não existe: `not_found`", async () => {
      await book(world);
      const id = await idOf("lia");
      for (const other of [id, NOBODY, "torto"])
        expect(await staff.joinPatients(id, other)).toEqual({ ok: false, error: "not_found" });
    });
  });

  describe("copiar", () => {
    const text = new TextDecoder();
    async function copyOf(patientId: string) {
      const packed: ArchivedFile[][] = [];
      const archive = { pack: (files: ArchivedFile[]) => (packed.push(files), new Uint8Array()) };
      const { session } = await world.staff();
      const copy = createPatientCopy({ ...world.deps, archive }, session, { requireTotp: false }, names);
      const done = await copy(patientId);
      const files = (packed[0] ?? []).map(({ name, content }) => [name, JSON.parse(text.decode(content))]);
      return { done, files: Object.fromEntries(files) };
    }

    it("leva a ficha, cada anamnese e os dados, com o que não foi enviado à parte", async () => {
      const first = await book(world);
      await send(first.gateway);
      world.clock.setTo(MONDAY, at(11));
      valueOf(await staff.setStatus(first.id, "completed"));
      valueOf(await staff.saveNote(first.id, { text: "Come tarde", revision: 0 }));
      valueOf(await staff.saveAgreement(first.id, { text: "Feijão\nFruta", revision: 0 }));
      const next = await book(world, { day: addDays(MONDAY, 2) }, "outro");
      await accept(next.gateway);
      valueOf(await next.gateway.saveDraft({ answers: { goals: ["energy"] }, screenId: "goals", revision: 0 }));
      const id = await idOf("lia");
      valueOf(await measure(id, 71));

      const { done, files } = await copyOf(id);
      expect(done).toMatchObject({ day: MONDAY });
      expect(Object.keys(files)).toEqual(["ficha", MONDAY, "dados", "rascunhos"]);
      expect(files["ficha"] as RecordDocumentInput).toMatchObject({
        patientName: LIA.name,
        visits: [
          { day: addDays(MONDAY, 2), hasAnswers: false, note: null },
          { day: MONDAY, status: "completed", hasAnswers: true, note: "Come tarde", agreement: ["Feijão", "Fruta"] },
        ],
        measurements: [{ measureId: "weight", value: 71 }],
      });
      expect(files[MONDAY]).toMatchObject({ patientName: LIA.name, report: { version: 1 } });
      expect(files["dados"]).toMatchObject({
        patient: { name: LIA.name, phone: "11900000001" },
        appointments: [{ intakes: [] }, { intakes: [{ version: 1 }], note: { text: "Come tarde" } }],
        measurements: [{ value: 71 }],
        consents: [{ appointmentId: first.id }, { appointmentId: next.id }],
      });
      const { changes, links, accesses } = files["dados"];
      expect(changes.map(({ type }: { type: string }) => type)).toEqual(["booked", "completed", "booked"]);
      expect(accesses).toContainEqual(expect.objectContaining({ action: "patient_exported", subjectId: id }));
      expect(links.length).toBeGreaterThan(1);
      expect(JSON.stringify(links)).not.toMatch(/hash/i);
      expect(JSON.stringify(files["dados"])).not.toContain("energy");
      expect(files["rascunhos"]).toMatchObject([{ answers: { goals: ["energy"] } }]);
    });

    it("de quem não existe é nula, e o pedido fica na trilha", async () => {
      expect((await copyOf(NOBODY)).done).toBeNull();
      expect(await trail()).toContain("patient_exported denied");
    });

    it("encaixe sem nenhuma resposta tem só a ficha e os dados", async () => {
      valueOf(await staff.createAppointment(staffBooking()));
      expect(Object.keys((await copyOf(await idOf("lia"))).files)).toEqual(["ficha", "dados"]);
    });
  });
}
