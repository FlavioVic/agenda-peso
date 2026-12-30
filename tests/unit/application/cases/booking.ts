import { beforeEach, describe, expect, it } from "vitest";
import type { BookingInput, PatientGateway } from "@/application/contracts";
import { calendarFile } from "@/application/patient-use-cases";
import { TooManyRequests } from "@/application/shared/request";
import { addDays, instantOf } from "@/domain/scheduling/time";
import { block, book, booking, CAIO, LIA, valueOf } from "../steps";
import { at, MONDAY, type OpenWorld, settings, TODAY, type World } from "../world";

export function bookingCases(open: OpenWorld) {
  let world: World;
  beforeEach(async () => {
    world = await open();
  });

  const everyAppointment = () => world.read(({ appointments }) => appointments.between(TODAY, addDays(TODAY, 90)));
  const everyPatient = () => world.read(({ patients }) => patients.search("", { day: TODAY, start: 0 }));

  describe("opções para marcar", () => {
    it("traz os dois tipos, a duração, o contato do consultório e só os dias com hora livre", async () => {
      const options = await world.patient().gateway.bookingOptions();
      expect(options.kinds.map(({ kind, durationMinutes }) => [kind, durationMinutes])).toEqual([
        ["first", 60],
        ["return", 30],
      ]);
      expect(options.practicePhone).toBe(settings.practice.phone);
      expect(options.responsible).toEqual({
        professionalName: "Helena Prado",
        professionalCrn: "CRN-3 00000",
        privacyContact: "privacidade@exemplo.com.br",
        city: "São Paulo",
      });
      const [first] = options.kinds;
      // Agora são 9h de quarta, e a antecedência é de 24 h.
      expect(first!.days[0]).toEqual({ day: addDays(TODAY, 1), starts: expect.arrayContaining([at(9), at(17)]) });
      expect(first!.days[0]!.starts).not.toContain(at(8, 30));
      expect(first!.days.every(({ starts }) => starts.length > 0)).toBe(true);
    });

    it("fecha a hora marcada, o bloqueio e o feriado", async () => {
      await book(world);
      const { gateway } = await world.staff();
      valueOf(await gateway.createBlock(block({ start: at(14), end: at(18), reason: "" })));
      const { kinds } = await world.patient("outro").gateway.bookingOptions();
      const days = new Map(kinds[0]!.days.map(({ day, starts }) => [day, starts]));
      expect(days.get(MONDAY)).toEqual([at(8), at(8, 30), at(9), at(11)]);
      expect(days.has("2027-03-25")).toBe(true);
      expect(days.has("2027-03-26")).toBe(false); // Sexta-feira Santa
    });
  });

  describe("marcar", () => {
    it("confirma, guarda o link neste aparelho e avisa pela fila", async () => {
      const { appointment, gateway, id } = await book(world);
      expect(appointment).toEqual({
        kind: "first",
        mode: "in_person",
        day: MONDAY,
        start: at(10),
        end: at(11),
        status: "confirmed",
        patientFirstName: "Lia",
        professionalName: "Helena Prado",
        place: "Rua das Laranjeiras, 100",
        meetingUrl: null,
        practicePhone: "11900000099",
        canChange: true,
        changeUntil: instantOf({ day: addDays(MONDAY, -1), start: at(10) }),
        cancelledByPractice: false,
        agreement: null,
        intake: "not_started",
      });
      expect(await gateway.appointment()).toEqual(appointment);
      expect(await gateway.privateLink()).toMatch(/\/c#[\w-]{43}$/);
      expect(await gateway.calendarHref()).toMatch(/\.ics$/);
      const open = await world.read(({ notices }) => notices.openForPatients());
      expect(open.map((notice) => [notice.kind, notice.appointment.id])).toEqual([
        ["booked", id],
        ["reminder", id],
      ]);
    });

    it("on-line traz o endereço da chamada, e não o do consultório, para os dois lados", async () => {
      const { meetingUrl } = settings.practice;
      const { appointment, id, session } = await book(world, { mode: "online" });
      expect(appointment).toMatchObject({ place: null, meetingUrl });
      const { gateway } = await world.staff();
      expect((await gateway.visit(id))!.appointment.meetingUrl).toBe(meetingUrl);
      expect(await calendarFile(world.deps, session)()).not.toContain(settings.practice.address);
    });

    it("recusa a hora que outra pessoa pegou entre ver e confirmar", async () => {
      await book(world, {}, "primeiro");
      const second = world.patient("segundo");
      expect(await second.gateway.book(booking(CAIO))).toEqual({ ok: false, error: "slot_taken" });
      expect(await second.gateway.appointment()).toBeNull();
    });

    it("dois ao mesmo tempo na mesma hora: um consegue", async () => {
      const results = await Promise.all([
        world.patient("primeiro").gateway.book(booking()),
        world.patient("segundo").gateway.book(booking({ ...CAIO, start: at(10, 30) })),
      ]);
      expect(results.map(({ ok }) => ok).sort()).toEqual([false, true]);
      expect(await everyAppointment()).toHaveLength(1);
    });

    it.each<[string, Partial<BookingInput>]>([
      ["antes da antecedência", { day: TODAY, start: at(16) }],
      ["depois da janela aberta", { day: addDays(TODAY, 61) }],
      ["fora do expediente", { start: at(12, 30) }],
      ["no fim de semana", { day: addDays(MONDAY, -1) }],
      ["fora da grade", { start: at(10, 10) }],
    ])("hora %s não está à venda", async (_when, change) => {
      expect(await world.patient().gateway.book(booking(change))).toMatchObject({ error: "slot_taken" });
    });

    it.each<[string, Partial<BookingInput>, string]>([
      ["só o primeiro nome", { name: "Lia" }, "invalid_name"],
      ["nome vazio", { name: "  " }, "invalid_name"],
      ["telefone sem DDD", { phone: "90000-0001" }, "invalid_phone"],
      ["telefone de letras", { phone: "abc" }, "invalid_phone"],
    ])("%s é recusado, com o campo para focar", async (_what, change, error) => {
      const result = await world.patient().gateway.book(booking(change));
      expect(result).toEqual({ ok: false, error, fieldId: error === "invalid_name" ? "name" : "phone" });
      expect(await everyPatient()).toEqual([]);
    });

    it("tipo que não se atende assim e pedido fora do formato são `invalid_visit`", async () => {
      const kinds = { ...settings.rules.kinds, return: { durationMinutes: 30, modes: ["online" as const] } };
      const changed = { ...settings, rules: { ...settings.rules, kinds } };
      await world.read((repositories) => repositories.settings.save(changed));
      const { gateway } = world.patient();
      expect(await gateway.book(booking({ kind: "return" }))).toEqual({ ok: false, error: "invalid_visit" });
      for (const wrong of [{ kind: "vip" }, { day: "2027-02-30" }, { start: 10.5 }, { idempotencyKey: "1" }]) {
        const input = { ...booking(), ...wrong } as BookingInput;
        expect(await gateway.book(input)).toEqual({ ok: false, error: "invalid_visit" });
      }
    });

    it("campo a mais não muda nada e não é guardado", async () => {
      const input = { ...booking(), cpf: "000.000.000-00", email: "lia@exemplo.com.br" };
      valueOf(await world.patient().gateway.book(input));
      const stored = await world.read(async ({ appointments }) => appointments.findByKey(input.idempotencyKey));
      expect(JSON.stringify(stored)).not.toMatch(/cpf|000\.000|exemplo/);
    });

    it.each([
      ["mesmo nome sem acento e sem caixa", { name: "LIA  moreira" }, 1],
      ["mesmo número, outro nome", { name: "Bento Moreira" }, 2],
      ["mesmo nome, outro número", { phone: CAIO.phone }, 2],
      ["os dois diferentes", CAIO, 2],
    ])("cadastro: %s", async (_what, person, total) => {
      await book(world, { name: "Lía Moreira" });
      await book(world, { ...person, start: at(14) }, "outro");
      expect(await everyPatient()).toHaveLength(total);
    });
  });

  describe("tentar de novo com a mesma chave", () => {
    it("devolve a consulta que já existe, mesmo que agora a pessoa peça outra hora", async () => {
      const { appointment, input } = await book(world);
      const other = world.patient("resposta perdida");
      expect(await other.gateway.book({ ...input, start: at(14) })).toEqual({ ok: true, value: appointment });
      expect(await other.gateway.appointment()).toEqual(appointment);
      expect(await everyAppointment()).toHaveLength(1);
    });

    it("no mesmo aparelho, não troca o link", async () => {
      const { gateway, session, input, token } = await book(world);
      valueOf(await gateway.book(input));
      expect((await session.read()).link).toBe(token);
    });

    it("dois pedidos juntos marcam uma vez", async () => {
      const input = booking();
      const { gateway } = world.patient();
      const results = await Promise.all([gateway.book(input), gateway.book(input)]);
      expect(results.every(({ ok }) => ok)).toBe(true);
      expect(await everyAppointment()).toHaveLength(1);
    });

    it("com outra pessoa, não entrega a consulta de ninguém", async () => {
      const { input } = await book(world);
      const stranger = world.patient("curioso");
      expect(await stranger.gateway.book({ ...input, ...CAIO })).toEqual({ ok: false, error: "invalid_visit" });
      expect(await stranger.gateway.appointment()).toBeNull();
    });
  });

  describe("limites", () => {
    const starts = [8, 9, 10, 11, 14, 15, 16, 17].map((hour) => at(hour));
    const slotOf = (index: number) => ({
      day: addDays(MONDAY, Math.floor(index / starts.length)),
      start: starts[index % starts.length]!,
    });
    const personOf = (index: number) => ({ phone: `119000001${String(index).padStart(2, "0")}` });
    const attempt = (index: number, person: Partial<BookingInput>, address: string) =>
      world.patient(`aparelho ${index}`, address).gateway.book(booking({ ...person, ...slotOf(index) }));

    it("a 4ª consulta do mesmo número e a 11ª da mesma rede recebem a mesma resposta, sem dizer qual foi", async () => {
      for (let index = 0; index < 3; index++) valueOf(await attempt(index, LIA, `casa ${index}`));
      const sameNumber = await attempt(3, LIA, "casa 3");
      for (let index = 4; index < 14; index++) valueOf(await attempt(index, personOf(index), "praça"));
      const sameNetwork = await attempt(14, personOf(14), "praça");
      expect(sameNumber).toEqual({ ok: false, error: "too_many" });
      expect(sameNetwork).toEqual(sameNumber);
    });

    it("esperar uma hora não abre mais dez para a mesma rede, e as outras seguem marcando", async () => {
      for (let index = 0; index < 10; index++) valueOf(await attempt(index, personOf(index), "praça"));
      world.clock.advance(61);
      expect(await attempt(10, personOf(10), "praça")).toEqual({ ok: false, error: "too_many" });
      valueOf(await attempt(10, personOf(10), "outra rede"));
      world.clock.advance(24 * 60);
      valueOf(await attempt(20, personOf(20), "praça"));
    });

    it("a 41ª do dia também, venha de onde vier", async () => {
      for (let index = 0; index < 40; index++) {
        valueOf(await attempt(index % 40, personOf(index), `rede ${index}`));
      }
      expect(await attempt(40, personOf(40), "rede 40")).toEqual({ ok: false, error: "too_many" });
    });

    it.each<[string, number, (gateway: PatientGateway) => Promise<unknown>]>([
      ["ver os horários", 60, (gateway) => gateway.bookingOptions()],
      ["remarcar", 10, (gateway) => gateway.reschedule({ day: MONDAY, start: at(10) })],
      ["cancelar", 10, (gateway) => gateway.cancel()],
      ["mandar as respostas", 10, (gateway) => gateway.submitIntake({ answers: {}, revision: 0 })],
    ])("%s vale %i vezes; depois, `TooManyRequests` até a janela passar", async (_what, times, attempt) => {
      const { gateway } = await book(world);
      for (let index = 0; index < times; index++) await attempt(gateway);
      await expect(attempt(gateway)).rejects.toBeInstanceOf(TooManyRequests);
      world.clock.advance(60);
      await attempt(gateway);
    });

    it("hora perdida e tentativa repetida não gastam a conta do dia", async () => {
      const { input } = await book(world);
      const lost = { ...CAIO, day: input.day, start: input.start };
      for (let index = 0; index < 40; index++) {
        const result = await world.patient("x", `rede ${index}`).gateway.book(booking(lost));
        expect(result).toMatchObject({ error: "slot_taken" });
      }
      valueOf(await world.patient("y").gateway.book(booking({ ...CAIO, start: at(14) })));
    });
  });
}
