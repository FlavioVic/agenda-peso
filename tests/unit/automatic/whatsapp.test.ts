import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { automaticMessages } from "@/content/notices";
import { PATIENT_NOTICE_KINDS } from "@/domain/notices/types";
import { createMessenger, createTemplates, isFromWhatsapp, readWebhook, readWhatsapp } from "@/infrastructure/whatsapp";
import { PROFESSIONAL } from "../content/phrases";

const APPOINTMENT = "0a1b2c3d-0000-4000-8000-000000000001";
const NOTICE = "0a1b2c3d-0000-4000-8000-000000000002";
const NUMBER = "106540352242922";
const settings = { token: "chave", phoneNumberId: NUMBER, appSecret: "segredo", verifyToken: "combinado" };
const message = {
  noticeId: NOTICE,
  appointmentId: APPOINTMENT,
  kind: "reminder" as const,
  phone: "11900000001",
  patientFirstName: "Lia",
  professionalName: "Helena Prado",
  day: "2027-03-15",
  start: 600,
  link: "https://agenda.example.com/c#abc",
};

const fakeFetch = (status = 200, body: object = {}) =>
  vi.fn(async (_url: string, _init: RequestInit) => new Response(JSON.stringify(body), { status }));
const bodyOf = (fetch: ReturnType<typeof fakeFetch>) => JSON.parse(String(fetch.mock.calls[0]![1].body));

describe("ajustes do WhatsApp", () => {
  const complete = {
    WHATSAPP_TOKEN: "chave",
    WHATSAPP_PHONE_NUMBER_ID: NUMBER,
    WHATSAPP_APP_SECRET: "segredo",
    WHATSAPP_VERIFY_TOKEN: "combinado",
  };
  it("nenhuma variável desliga, todas ligam, e pela metade não sobe", () => {
    expect(readWhatsapp({})).toBeNull();
    expect(readWhatsapp(complete)).toEqual(settings);
    expect(() => readWhatsapp({ ...complete, WHATSAPP_APP_SECRET: "" })).toThrow("WHATSAPP_APP_SECRET");
  });
});

describe("o que sai", () => {
  it("vai o modelo aprovado, com os lugares preenchidos e os botões dizendo de qual consulta falam", async () => {
    const fetch = fakeFetch();
    await createMessenger(settings, { fetch: fetch as never }).send(message);
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toMatch(new RegExp(`^https://graph\\.facebook\\.com/v\\d+\\.0/${NUMBER}/messages$`));
    expect(new Headers(init.headers).get("authorization")).toBe("Bearer chave");
    const sent = bodyOf(fetch);
    expect(sent).toMatchObject({ to: "5511900000001", type: "template", biz_opaque_callback_data: NOTICE });
    const [text, coming, change] = sent.template.components;
    const values = Object.fromEntries(
      text.parameters.map((item: { parameter_name: string; text: string }) => [item.parameter_name, item.text]),
    );
    expect(values).toEqual({
      nome: "Lia",
      profissional: "Helena Prado",
      quando: "segunda, 15 de março, às 10h",
      link: message.link,
    });
    expect(coming.parameters[0].payload).toBe(`coming:${APPOINTMENT}`);
    expect(change.parameters[0].payload).toBe(`change:${APPOINTMENT}`);
  });

  it("recusa vira só o código: a mensagem da Meta costuma repetir o telefone", async () => {
    const fetch = fakeFetch(400, { error: { code: 131026, message: "5511900000001 não recebe" } });
    const error = await createMessenger(settings, { fetch: fetch as never })
      .send(message)
      .catch((reason: unknown) => reason);
    expect(error).toMatchObject({ name: "WhatsappError", code: "131026" });
    expect(String(error)).not.toContain("5511900000001");
  });
});

describe("modelos para a Meta aprovar", () => {
  it.each(PATIENT_NOTICE_KINDS)("%s cabe nas regras", (kind) => {
    const { body, buttons } = automaticMessages[kind];
    expect(body.length + PROFESSIONAL.length + 60).toBeLessThan(1024);
    // A Meta recusa modelo que começa ou acaba num lugar a preencher.
    expect(body).not.toMatch(/^\{\{|\}\}$/);
    expect(body.match(/\{\{(\w+)\}\}/g)).toEqual(["{{nome}}", "{{profissional}}", "{{quando}}", "{{link}}"]);
    for (const label of Object.values(buttons ?? {})) expect(label.length).toBeLessThanOrEqual(25);
  });

  it("um que já existe não impede os outros", async () => {
    let call = 0;
    const fetch = async () =>
      ++call === 1
        ? new Response(JSON.stringify({ error: { code: 2388024 } }), { status: 400 })
        : new Response("{}", { status: 200 });
    const results = await createTemplates({ businessAccountId: "1", token: "chave" }, { fetch: fetch as never });
    expect(results).toHaveLength(PATIENT_NOTICE_KINDS.length);
    expect(results.filter(({ error }) => error)).toEqual([
      { name: "agenda_peso_booked", error: expect.stringContaining("2388024") },
    ]);
  });
});

describe("o que chega", () => {
  const envelope = (value: object, number = NUMBER) =>
    JSON.stringify({ entry: [{ changes: [{ value: { metadata: { phone_number_id: number }, ...value } }] }] });

  it("só vale com a assinatura da Meta", () => {
    const body = envelope({});
    const signed = `sha256=${createHmac("sha256", "segredo").update(body).digest("hex")}`;
    expect(isFromWhatsapp(body, signed, "segredo")).toBe(true);
    expect(isFromWhatsapp(`${body} `, signed, "segredo")).toBe(false);
    expect(isFromWhatsapp(body, signed, "outro")).toBe(false);
    for (const wrong of [null, "", "sha256=", "sha256=zz", signed.slice(7)])
      expect(isFromWhatsapp(body, wrong, "segredo")).toBe(false);
  });

  it("lê texto, botão e o que não foi entregue, e põe o nono dígito que a Meta tira", () => {
    const body = envelope({
      messages: [
        { id: "a", from: "5511900000001", type: "text", text: { body: "vou" } },
        { id: "b", from: "551190000001", type: "button", button: { payload: `coming:${APPOINTMENT}`, text: "Eu vou" } },
        { id: "c", from: "5511900000001", type: "button", button: { payload: "cancel:tudo", text: "Oi" } },
        { id: "d", from: "5511900000001", type: "audio" },
        { id: "e", from: "5511900000001", type: "reaction" },
        { id: "f", type: "text", text: { body: "sem número" } },
      ],
      statuses: [
        { status: "failed", biz_opaque_callback_data: NOTICE },
        { status: "delivered", biz_opaque_callback_data: APPOINTMENT },
        { status: "failed", biz_opaque_callback_data: "torto" },
      ],
    });
    expect(readWebhook(body, NUMBER)).toEqual({
      replies: [
        { id: "a", phone: "11900000001", button: null, text: "vou" },
        { id: "b", phone: "11990000001", button: { intent: "coming", appointmentId: APPOINTMENT }, text: "Eu vou" },
        { id: "c", phone: "11900000001", button: null, text: "Oi" },
        { id: "d", phone: "11900000001", button: null, text: "" },
      ],
      undelivered: [NOTICE],
    });
  });

  it("recado para outro número do mesmo aplicativo, e lixo, não são nossos", () => {
    const messages = [{ id: "a", from: "5511900000001", type: "text", text: { body: "vou" } }];
    const nothing = { replies: [], undelivered: [] };
    expect(readWebhook(envelope({ messages }, "999"), NUMBER)).toEqual(nothing);
    for (const body of ["", "null", "{}", '{"entry":1}']) expect(readWebhook(body, NUMBER)).toEqual(nothing);
  });
});
