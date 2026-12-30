import { beforeEach, describe, expect, it } from "vitest";
import type { StaffGateway } from "@/application/contracts";
import { InvalidRequest } from "@/application/shared/request";
import { addDays } from "@/domain/scheduling/time";
import { newKey, ANSWERS, book, CAIO, LIA, send, staffBooking, valueOf, NOBODY } from "../steps";
import { at, MONDAY, type OpenWorld, TODAY, type World } from "../world";

export function patientsCases(open: OpenWorld) {
  let world: World;
  let staff: StaffGateway;
  beforeEach(async () => {
    world = await open();
    staff = (await world.staff()).gateway;
  });

  const idOf = async (query: string) => (await staff.patients(query))[0]!.id;

  describe("chamar de volta", () => {
    const came = async () => {
      const { id } = await book(world, LIA);
      world.clock.setTo(MONDAY, at(11));
      valueOf(await staff.setStatus(id, "completed"));
      return idOf("lia");
    };

    it("a mensagem leva o link de marcar, e o dia fica anotado até a pessoa voltar", async () => {
      const id = await came();
      expect(await staff.patients("lia")).toMatchObject([{ calledOn: null }]);
      const { text, whatsappUrl } = valueOf(await staff.inviteBack(id));
      expect(text).toContain("/marcar/retorno");
      expect(whatsappUrl).toContain("wa.me/5511900000001?text=");
      expect(await staff.patients("lia")).toMatchObject([{ calledOn: MONDAY }]);
      expect(await staff.patient(id)).toMatchObject({ calledOn: MONDAY });

      const back = await book(world, { ...LIA, kind: "return", day: addDays(MONDAY, 7) }, "volta");
      world.clock.setTo(addDays(MONDAY, 7), at(11));
      valueOf(await staff.setStatus(back.id, "completed"));
      expect(await staff.patients("lia")).toMatchObject([{ calledOn: null }]);
    });

    it("quem já marcou não é chamado, e ficha que não existe também não", async () => {
      await book(world, LIA);
      expect(await staff.inviteBack(await idOf("lia"))).toEqual({ ok: false, error: "stale" });
      expect(await staff.inviteBack(NOBODY)).toEqual({ ok: false, error: "not_found" });
    });
  });

  describe("lista", () => {
    it("busca por nome sem acento e por telefone com máscara, com a próxima e a última consulta", async () => {
      const { id } = await book(world, { name: "Antônia Sá" });
      await book(world, { ...CAIO, start: at(14) }, "outro");
      for (const query of ["antonia", "SÁ", "(11) 90000-0001", "0000-0001"]) {
        expect(await staff.patients(query)).toMatchObject([{ name: "Antônia Sá", phone: "11900000001" }]);
      }
      expect((await staff.patients("")).map(({ name }) => name)).toEqual(["Antônia Sá", "Caio Bastos"]);
      expect(await staff.patients("ninguém")).toEqual([]);
      const [before] = await staff.patients("antonia");
      expect(before).toMatchObject({ next: { appointmentId: id, day: MONDAY, start: at(10) }, lastVisit: null });
      world.clock.setTo(MONDAY, at(11));
      valueOf(await staff.setStatus(id, "completed"));
      expect((await staff.patients("antonia"))[0]).toMatchObject({ next: null, lastVisit: MONDAY });
    });
  });

  describe("ficha", () => {
    it("separa a próxima do histórico, com anamneses, anotação e o que mudou entre as duas últimas", async () => {
      const first = await book(world);
      await send(first.gateway);
      world.clock.setTo(MONDAY, at(11));
      valueOf(await staff.setStatus(first.id, "completed"));
      valueOf(await staff.saveNote(first.id, { text: "Primeira", revision: 0 }));
      const second = await book(world, { day: addDays(MONDAY, 3), kind: "return" }, "outro");
      await send(second.gateway, { ...ANSWERS, sleep: "poor" });
      const view = (await staff.patient(await idOf("lia")))!;
      expect(view).toMatchObject({ name: "Lia Moreira", next: { id: second.id }, samePhone: [] });
      expect(view.visits).toMatchObject([
        { appointment: { id: first.id, status: "completed" }, intakes: [{ version: 1 }], note: "Primeira" },
      ]);
      expect(view.changes).toMatchObject([{ fieldId: "sleep", before: null }]);
    });

    it("a próxima é a primeira que vem, e as outras futuras ficam no histórico", async () => {
      const far = await book(world, { day: addDays(MONDAY, 7) });
      const near = await book(world, {}, "outro");
      const view = (await staff.patient(await idOf("lia")))!;
      expect(view.next!.id).toBe(near.id);
      expect(view.visits.map(({ appointment }) => appointment.id)).toEqual([far.id]);
    });

    it("mostra os outros cadastros do mesmo número", async () => {
      await book(world);
      await book(world, { name: "Bento Moreira", start: at(14) }, "outro");
      const bento = await idOf("bento");
      expect((await staff.patient(await idOf("lia")))!.samePhone).toEqual([{ id: bento, name: "Bento Moreira" }]);
    });

    it("que não existe é nula", async () => {
      expect(await staff.patient(NOBODY)).toBeNull();
      expect(await staff.patient("torto")).toBeNull();
    });
  });

  describe("corrigir", () => {
    it("só o nome: os links continuam valendo", async () => {
      const { gateway } = await book(world);
      expect(await staff.updatePatient(await idOf("lia"), { ...LIA, name: "Lia Moreira Sá" })).toEqual({
        ok: true,
        value: null,
      });
      expect(await staff.patients("sá")).toHaveLength(1);
      expect(await gateway.appointment()).not.toBeNull();
    });

    it("o número: caem os links de todas as consultas desse cadastro, e só deles", async () => {
      const first = await book(world);
      const second = await book(world, { start: at(14) }, "outro");
      const caio = await book(world, { ...CAIO, start: at(16) }, "celular do Caio");
      valueOf(await staff.updatePatient(await idOf("lia"), { ...LIA, phone: "(11) 90000-0077" }));
      expect(await first.gateway.appointment()).toBeNull();
      expect(await second.gateway.appointment()).toBeNull();
      expect(await caio.gateway.appointment()).not.toBeNull();
    });

    it("para dados de outra ficha: `already_exists`, com a ficha para abrir, e nada muda", async () => {
      const { gateway } = await book(world);
      await book(world, { ...CAIO, start: at(14) }, "outro");
      const result = await staff.updatePatient(await idOf("lia"), CAIO);
      expect(result).toEqual({ ok: false, error: "already_exists", existingId: await idOf("caio") });
      expect(await gateway.appointment()).not.toBeNull();
    });

    it("nome, telefone e cadastro que não servem", async () => {
      await book(world);
      const id = await idOf("lia");
      expect(await staff.updatePatient(id, { ...LIA, name: "" })).toMatchObject({ error: "invalid_name" });
      expect(await staff.updatePatient(id, { ...LIA, phone: "9" })).toMatchObject({ error: "invalid_phone" });
      expect(await staff.updatePatient(NOBODY, LIA)).toEqual({ ok: false, error: "not_found" });
    });
  });

  describe("medidas", () => {
    const three = [
      { measureId: "weight", value: 71.44 },
      { measureId: "waist", value: 80 },
      { measureId: "bodyFat", value: 24.1 },
    ];
    const pointsOf = async (id: string) =>
      (await staff.patient(id))!.measures.flatMap((series) => series.points.map((point) => [series.id, point.value]));

    it("entram várias de uma vez, com método, e uma se apaga", async () => {
      await book(world);
      const id = await idOf("lia");
      valueOf(
        await staff.addMeasurements(id, {
          day: TODAY,
          values: three,
          method: " Bioimpedância ",
          idempotencyKey: newKey(),
        }),
      );
      const [weight] = (await staff.patient(id))!.measures;
      expect(weight).toMatchObject({ id: "weight", unit: "kg", points: [{ value: 71.4, method: "Bioimpedância" }] });
      expect(await pointsOf(id)).toHaveLength(3);
      expect(await staff.removeMeasurement(weight!.points[0]!.id)).toEqual({ ok: true, value: null });
      expect(await pointsOf(id)).toEqual([
        ["waist", 80],
        ["bodyFat", 24.1],
      ]);
      expect(await staff.removeMeasurement(weight!.points[0]!.id)).toEqual({ ok: false, error: "not_found" });
    });

    it.each([
      ["número impossível", { values: [three[1]!, { measureId: "weight", value: 714 }] }, "weight"],
      ["medida que não existe", { values: [{ measureId: "neck", value: 30 }] }, "neck"],
      ["a mesma duas vezes", { values: [three[0]!, three[0]!] }, "weight"],
      ["nenhuma", { values: [] }, "values"],
      ["dia que ainda não chegou", { day: addDays(TODAY, 1) }, "day"],
    ])("%s é `invalid`, e não entra nem a parte certa", async (_what, change, fieldId) => {
      await book(world);
      const id = await idOf("lia");
      const input = { day: TODAY, values: three, method: null, idempotencyKey: newKey(), ...change };
      expect(await staff.addMeasurements(id, input)).toEqual({ ok: false, error: "invalid", fieldId });
      expect(await pointsOf(id)).toEqual([]);
    });

    it("mandada de novo com a mesma chave, vale a última e conta uma vez", async () => {
      await book(world);
      const id = await idOf("lia");
      const input = { day: TODAY, values: three, method: null, idempotencyKey: newKey() };
      valueOf(await staff.addMeasurements(id, input));
      valueOf(await staff.addMeasurements(id, { ...input, values: [{ measureId: "weight", value: 72 }] }));
      expect(await pointsOf(id)).toEqual([["weight", 72]]);
      valueOf(await staff.addMeasurements(id, { ...input, idempotencyKey: newKey() }));
      expect(await pointsOf(id)).toHaveLength(4);
    });

    it("de quem não existe: `not_found`", async () => {
      const input = { day: TODAY, values: three, method: null, idempotencyKey: newKey() };
      expect(await staff.addMeasurements(NOBODY, input)).toEqual({ ok: false, error: "not_found" });
      expect(await staff.removeMeasurement("torto")).toEqual({ ok: false, error: "not_found" });
    });
  });

  describe("anotação", () => {
    it("sobe a revisão, e quem está atrás recebe `conflict` sem apagar o texto", async () => {
      const { id } = await book(world);
      const other = (await world.staff("celular do consultório")).gateway;
      expect(await staff.saveNote(id, { text: "Come tarde", revision: 0 })).toEqual({
        ok: true,
        value: { revision: 1 },
      });
      expect(await other.saveNote(id, { text: "Outro texto", revision: 0 })).toEqual({ ok: false, error: "conflict" });
      expect(await staff.saveNote(id, { text: "Come tarde", revision: 0 })).toEqual({
        ok: true,
        value: { revision: 1 },
      });
      expect(await other.saveNote(id, { text: "", revision: 1 })).toEqual({ ok: true, value: { revision: 2 } });
      expect((await staff.visit(id))!.note).toEqual({ text: "", revision: 2, savedAt: world.clock.now() });
    });

    it("de consulta que não existe é pedido torto", async () => {
      await expect(staff.saveNote(NOBODY, { text: "x", revision: 0 })).rejects.toBeInstanceOf(InvalidRequest);
    });
  });

  it("encaixe novo já aparece na busca", async () => {
    valueOf(await staff.createAppointment(staffBooking({ patient: { name: "Rui", phone: "11900000003" } })));
    expect(await staff.patients("rui")).toMatchObject([{ next: { day: MONDAY } }]);
  });
}
