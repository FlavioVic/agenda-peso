import { createHmac } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { newRequest, request as current } from "./next-stub";
import { clock, server } from "./server-stub";
import * as patientActions from "@/app/_server/patient-actions";
import { GET as wakeByGet, POST as wake } from "@/app/api/avisos/despachar/route";
import { GET as verify, POST as receive } from "@/app/api/whatsapp/route";
import type { Messenger } from "@/application/ports";
import { booking } from "../application/steps";
import { NOW, settings } from "../application/world";

const URL_ = "https://agenda.example.com/api/whatsapp";
const whatsapp = { token: "chave", phoneNumberId: "1", appSecret: "segredo", verifyToken: "combinado" };
const send = vi.fn<Messenger["send"]>(async () => {});
const reply = vi.fn<Messenger["reply"]>(async () => {});

beforeEach(async () => {
  clock.set(NOW);
  vi.clearAllMocks();
  server.environment.whatsapp = whatsapp;
  server.dependencies.messenger = { isSimulated: false, send, reply };
  await server.dependencies.unitOfWork.run((repositories) => repositories.settings.save(settings));
  newRequest();
});

const signed = (body: string, secret = whatsapp.appSecret) =>
  new Request(URL_, {
    method: "POST",
    body,
    headers: { "x-hub-signature-256": `sha256=${createHmac("sha256", secret).update(body).digest("hex")}` },
  });

describe("tudo sai sozinho", () => {
  it("marcou, a resposta sai, e a mensagem vai logo atrás", async () => {
    await patientActions.book(booking({ start: 540 }));
    expect(send).not.toHaveBeenCalled();
    for (const work of current.later) await work();
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ kind: "booked", patientFirstName: "Lia" }));
  });

  it("o despertador da Vercel chama por GET, e sem o segredo ninguém acorda nada", async () => {
    expect((await wakeByGet(new Request(URL_))).status).toBe(401);
    const secret = server.environment.keys.schedulerSecret.toString("hex");
    const woken = await wake(new Request(URL_, { method: "POST", headers: { authorization: `Bearer ${secret}` } }));
    expect(woken.status).toBe(200);
    expect(await woken.json()).toMatchObject({ messages: { failed: 0 }, summaries: 0 });
  });
});

describe("o endereço que a Meta chama", () => {
  it("responde ao desafio só com a senha combinada", async () => {
    const ask = (token: string) =>
      verify(new Request(`${URL_}?hub.mode=subscribe&hub.verify_token=${token}&hub.challenge=42`));
    expect(await (await ask("combinado")).text()).toBe("42");
    expect((await ask("chute")).status).toBe(403);
  });

  it("sem assinatura não entra; com ela, responde ao paciente", async () => {
    const message = { id: "w1", from: "5511900000001", type: "text", text: { body: "que horas mesmo?" } };
    const value = { metadata: { phone_number_id: "1" }, messages: [message] };
    const body = JSON.stringify({ entry: [{ changes: [{ value }] }] });
    expect((await receive(signed(body, "outro"))).status).toBe(401);
    expect(reply).not.toHaveBeenCalled();
    expect((await receive(signed(body))).status).toBe(200);
    expect(reply).toHaveBeenCalledWith({
      phone: "11900000001",
      text: expect.stringContaining("Fale com o consultório"),
    });
  });

  it("se a resposta não sai, pede para a Meta mandar de novo", async () => {
    reply.mockRejectedValueOnce(new Error("fora do ar"));
    const message = { id: "w2", from: "5511900000001", type: "text", text: { body: "oi" } };
    const value = { metadata: { phone_number_id: "1" }, messages: [message] };
    const body = JSON.stringify({ entry: [{ changes: [{ value }] }] });
    expect((await receive(signed(body))).status).toBe(500);
    expect((await receive(signed(body))).status).toBe(200);
  });

  it("sem WhatsApp configurado o endereço não existe", async () => {
    server.environment.whatsapp = null;
    expect((await verify(new Request(URL_))).status).toBe(404);
    expect((await receive(signed("{}"))).status).toBe(404);
  });
});
