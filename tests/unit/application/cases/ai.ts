import { beforeEach, describe, expect, it } from "vitest";
import { summarizeIntakes } from "@/application/intake/summarize";
import { receiveReply } from "@/application/notices";
import type { PatientReply } from "@/application/ports";
import { openPrivateLink } from "@/application/patient-use-cases";
import { accept, ANSWERS, book, CAIO, LIA, newKey, send, SHRIMP, tokenIn, valueOf } from "../steps";
import { outside, SUMMARY } from "../outside";
import { at, MONDAY, type OpenWorld, type World } from "../world";

const PHONE = "11900000001";

export function aiCases(open: OpenWorld) {
  let world: World;
  let out: ReturnType<typeof outside>;
  beforeEach(async () => {
    world = await open();
    out = outside();
    world.deps.messenger = out.messenger;
    world.deps.assistant = out.assistant;
  });

  describe("respostas dos pacientes", () => {
    const reply = (change: Partial<PatientReply> = {}): PatientReply => ({
      id: newKey(),
      phone: PHONE,
      button: null,
      text: "vou sim",
      ...change,
    });
    const receive = (change?: Partial<PatientReply>) => receiveReply(world.deps, reply(change), out.onError);
    const visitOf = async (id: string) => (await (await world.staff()).gateway.visit(id))!.appointment;

    it("o botão anota que a pessoa vem, sem perguntar à IA", async () => {
      const { id } = await book(world);
      expect(await receive({ button: { intent: "coming", appointmentId: id } })).toBe("coming");
      expect(out.asked).toEqual([]);
      expect(out.replies).toMatchObject([{ phone: PHONE, text: expect.stringContaining("15 de março") }]);
      expect(await visitOf(id)).toMatchObject({ saidComing: true, status: "confirmed" });
    });

    it("mudou de hora: o que a pessoa disse valia para a outra", async () => {
      const { id, gateway } = await book(world);
      await receive({ button: { intent: "coming", appointmentId: id } });
      valueOf(await gateway.reschedule({ day: MONDAY, start: at(15) }));
      expect((await visitOf(id)).saidComing).toBe(false);
    });

    it("texto solto passa pela IA, e querer mudar devolve o link sem mexer na agenda", async () => {
      const { id } = await book(world);
      out.intent = "change";
      expect(await receive({ text: "não vou conseguir" })).toBe("change");
      expect(out.asked).toEqual(["não vou conseguir"]);
      const token = tokenIn(out.replies[0]!.text);
      const phone = world.patient("outro celular");
      expect(await openPrivateLink(world.deps, phone.session)(token)).toBe(true);
      expect(await visitOf(id)).toMatchObject({ status: "confirmed", start: at(10) });
    });

    it("duas consultas no mesmo número: a IA não adivinha de qual é", async () => {
      await book(world);
      await book(world, { ...CAIO, phone: LIA.phone, start: at(14) }, "celular do Caio");
      expect(await receive()).toBe("other");
      expect(out.asked).toEqual([]);
      expect(out.replies[0]!.text).toContain("(11) 90000-0099");
    });

    it("botão de uma consulta de outro número não vale", async () => {
      const { id } = await book(world);
      await book(world, { ...CAIO, start: at(14) }, "celular do Caio");
      expect(await receive({ phone: "11900000002", button: { intent: "coming", appointmentId: id } })).toBe("other");
      expect((await visitOf(id)).saidComing).toBe(false);
    });

    it("número que não é de paciente fica sem resposta, e o recado repetido também", async () => {
      expect(await receive({ phone: "11955555555" })).toBeNull();
      await book(world);
      const id = newKey();
      expect(await receive({ id })).toBe("coming");
      expect(await receive({ id })).toBeNull();
      expect(out.replies).toHaveLength(1);
    });

    it("IA fora do ar ou recado comprido: a pessoa é mandada para quem atende", async () => {
      await book(world);
      expect(await receive({ text: "a".repeat(600) })).toBe("other");
      const { readReply } = out.assistant;
      out.assistant.readReply = () => Promise.reject(new Error("fora do ar"));
      expect(await receive()).toBe("other");
      out.assistant.readReply = readReply;
      expect(out.errors).toHaveLength(1);
    });

    it("se a resposta não sai, o mesmo recado pode voltar", async () => {
      await book(world);
      const id = newKey();
      out.isDown = true;
      await expect(receive({ id, button: null, text: "" })).rejects.toThrow("fora do ar");
      out.isDown = false;
      expect(await receive({ id, text: "" })).toBe("other");
    });
  });

  describe("resumo da anamnese", () => {
    const summarize = () => summarizeIntakes(world.deps, out.onError);
    const summaryOf = async (id: string) => (await (await world.staff()).gateway.visit(id))!.summary;

    it("sai uma vez, sem nome nem telefone, aparece na consulta e deixa rastro", async () => {
      const { gateway, id } = await book(world);
      expect(await summaryOf(id)).toBeNull();
      await send(gateway, { ...SHRIMP, message: "Quero voltar a correr" });
      expect(await summarize()).toBe(1);
      expect(await summarize()).toBe(0);
      const asked = JSON.stringify(out.asked);
      expect(asked).toContain("Quero voltar a correr");
      for (const secret of ["Lia", "Moreira", PHONE, "90000", id, "guardianName"]) expect(asked).not.toContain(secret);
      expect(await summaryOf(id)).toEqual(SUMMARY);
      expect((await world.read(({ audit }) => audit.recent(10))).map(({ action }) => action)).toContain(
        "summary_written",
      );
    });

    it("respostas corrigidas pedem outro resumo, e o velho não aparece no lugar", async () => {
      const { gateway, id } = await book(world);
      await send(gateway);
      await summarize();
      await send(gateway, SHRIMP);
      expect(await summaryOf(id)).toBeNull();
      expect(await summarize()).toBe(1);
      expect(await summaryOf(id)).toEqual(SUMMARY);
    });

    it("quem aceitou o texto antigo, que não falava de IA, fica de fora", async () => {
      const { gateway, id } = await book(world);
      await accept(gateway);
      const submittedAt = world.clock.now();
      await world.read(({ intakes }) =>
        intakes.append({ appointmentId: id, version: 1, answers: ANSWERS, consentVersion: "2026-12-25", submittedAt }),
      );
      expect(await summarize()).toBe(0);
      expect(out.asked).toEqual([]);
    });

    it("com a IA fora do ar tenta três vezes, e no dia seguinte de novo", async () => {
      const { gateway } = await book(world);
      await send(gateway);
      out.isDown = true;
      for (let time = 0; time < 5; time++) expect(await summarize()).toBe(0);
      expect(out.asked).toHaveLength(3);
      out.isDown = false;
      world.clock.advance(25 * 60);
      expect(await summarize()).toBe(1);
    });

    it("sem chave da IA, nada sai do sistema", async () => {
      const { gateway } = await book(world);
      await send(gateway);
      expect(await summarizeIntakes({ ...world.deps, assistant: null })).toBe(0);
    });
  });
}
