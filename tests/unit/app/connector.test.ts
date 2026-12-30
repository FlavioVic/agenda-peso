import { createHash, randomBytes } from "node:crypto";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { beforeEach, describe, expect, it } from "vitest";
import { newRequest, request as current } from "./next-stub";
import { clock, server } from "./server-stub";
import { GET as describeServer } from "@/app/.well-known/oauth-authorization-server/[[...path]]/route";
import { GET as describeResource } from "@/app/.well-known/oauth-protected-resource/[[...path]]/route";
import { POST as callMcp } from "@/app/api/mcp/route";
import { POST as register } from "@/app/api/mcp/registrar/route";
import { POST as exchange } from "@/app/api/mcp/token/route";
import * as patientActions from "@/app/_server/patient-actions";
import * as staffActions from "@/app/_server/staff-actions";
import { connectorTools } from "@/content/connector";
import { ANSWERS, booking } from "../application/steps";
import { MONDAY, NOW, settings } from "../application/world";

const SITE = "https://agenda.example.com";
const MCP = `${SITE}/api/mcp`;
const CALLBACK = "https://claude.ai/api/mcp/auth_callback";
const PASSWORD = "cinco jacas na varanda";

beforeEach(async () => {
  clock.set(NOW);
  const passwordHash = await server.dependencies.passwords.hash(PASSWORD);
  await server.dependencies.unitOfWork.run(async (repositories) => {
    await repositories.settings.save(settings);
    await repositories.account.update({ passwordHash });
  });
  newRequest();
});

const post = (url: string, body: string, headers: Record<string, string> = {}) =>
  new Request(url, { method: "POST", body, headers });

/** O caminho inteiro, como um assistente de verdade faz: descobre, se apresenta, pede, troca. */
async function connect(): Promise<string> {
  const refused = await callMcp(post(MCP, "{}", { host: "agenda.example.com" }));
  expect(refused.status).toBe(401);
  const pointer = /resource_metadata="([^"]+)"/.exec(refused.headers.get("www-authenticate")!)![1]!;
  const resource = await (await describeResource(new Request(pointer))).json();
  expect(resource).toMatchObject({ resource: MCP, authorization_servers: [expect.stringContaining(SITE)] });
  const metadata = await (await describeServer(new Request(`${SITE}/.well-known/oauth-authorization-server`))).json();
  expect(metadata).toMatchObject({ code_challenge_methods_supported: ["S256"], token_endpoint: `${MCP}/token` });

  const registered = await register(
    post(metadata.registration_endpoint, JSON.stringify({ client_name: "Claude", redirect_uris: [CALLBACK] })),
  );
  expect(registered.status).toBe(201);
  const { client_id } = await registered.json();

  const code_verifier = randomBytes(32).toString("base64url");
  await staffActions.signIn({ password: PASSWORD, trustDevice: false });
  const allowed = await staffActions.allowConnector({
    clientId: client_id,
    redirectUri: CALLBACK,
    codeChallenge: createHash("sha256").update(code_verifier).digest("base64url"),
    state: null,
  });
  if (!("value" in allowed) || !allowed.value.ok) throw new Error("Não deixou ligar.");
  const code = new URL(allowed.value.value.redirectTo).searchParams.get("code")!;

  // Daqui em diante é o servidor do assistente que fala: ele não tem os cookies da pessoa.
  newRequest();
  const form = { grant_type: "authorization_code", code, code_verifier, client_id, redirect_uri: CALLBACK };
  const exchanged = await exchange(post(metadata.token_endpoint, new URLSearchParams(form).toString()));
  expect(exchanged.headers.get("cache-control")).toBe("no-store");
  const { access_token, token_type, expires_in } = await exchanged.json();
  expect({ token_type, days: expires_in / 86400 }).toEqual({ token_type: "Bearer", days: 90 });
  return access_token;
}

async function openClient(token: string) {
  const client = new Client({ name: "teste", version: "1.0.0" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(MCP), {
      fetch: (url, init) => {
        const headers = new Headers(init?.headers);
        headers.set("host", "agenda.example.com");
        return callMcp(new Request(url, { ...init, headers }));
      },
      requestInit: { headers: { Authorization: `Bearer ${token}` } },
    }),
  );
  const call = async (name: string, input: Record<string, unknown> = {}) => {
    const result = await client.callTool({ name, arguments: input });
    const text = (result.content as { text: string }[])[0]!.text;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return { isError: result.isError === true, text, data: result.structuredContent as any };
  };
  return { client, call };
}

describe("um assistente de IA ligado à agenda", () => {
  it("vê o que pode fazer, e só o que é leitura se diz leitura", async () => {
    const { client } = await openClient(await connect());
    expect(client.getInstructions()).toContain("quarta, 10 de março de 2027");
    const { tools } = await client.listTools();
    const names = Object.keys(connectorTools).filter((name) => name.includes("_"));
    expect(tools.map(({ name }) => name).sort()).toEqual(names.sort());
    const reading = tools.filter(({ annotations }) => annotations?.readOnlyHint).map(({ name }) => name);
    expect(reading.sort()).toEqual(["find_free_times", "find_patients", "list_appointments", "list_messages"]);
  });

  it("acha hora, marca, muda e cancela, e o paciente é avisado depois de cada uma", async () => {
    const { call } = await openClient(await connect());
    const free = await call("find_free_times", { from: MONDAY, days: 1, kind: "first" });
    expect(free.data.days[0]).toMatchObject({ day: MONDAY, weekday: "segunda" });
    expect(free.data.days[0].times).toContain("10:00");

    const visit = { kind: "first", mode: "in_person", day: MONDAY, start: "10:00" };
    const booked = await call("book_appointment", { ...visit, name: "Rui Barros", phone: "11 90000-0055" });
    expect(booked.isError).toBe(false);
    expect(current.later).toHaveLength(1);
    // O link abre a consulta do paciente: não é do assistente.
    expect(booked.text).not.toContain("/c#");
    const { appointmentId } = booked.data;

    expect((await call("book_appointment", { ...visit, name: "Ana Dias", phone: "11 90000-0056" })).text).toBe(
      connectorTools.errors.slot_taken,
    );
    const [found] = (await call("find_patients", { query: "Rui" })).data.patients;
    expect(found).toMatchObject({ name: "Rui Barros", phoneEnding: "0055", next: { appointmentId, start: "10:00" } });

    await call("reschedule_appointment", { appointmentId, day: MONDAY, start: "15:30" });
    const [moved] = (await call("list_appointments", { from: MONDAY, days: 1 })).data.appointments;
    expect(moved).toMatchObject({ id: appointmentId, start: "15:30", patientName: "Rui Barros", status: "confirmed" });
    expect((await call("list_messages")).data).toMatchObject({ sending: "manual", waiting: [{}, {}] });

    expect((await call("set_appointment_status", { appointmentId, status: "cancelled" })).isError).toBe(false);
    const [cancelled] = (await call("list_appointments", { from: MONDAY, days: 1 })).data.appointments;
    expect(cancelled?.status ?? "cancelled").toBe("cancelled");
  });

  it("o que o paciente respondeu não passa por aqui, nem o telefone inteiro", async () => {
    await patientActions.book(booking({ name: "Lia Moreira", start: 660 }));
    const state = await patientActions.intake();
    if (!("value" in state) || !state.value.ok) throw new Error("A anamnese não abriu.");
    await patientActions.acceptConsent(state.value.value.consent.version);
    await patientActions.submitIntake({ answers: { ...ANSWERS, message: "tomo losartana" }, revision: 0 });
    newRequest();
    const { call } = await openClient(await connect());
    const seen = [
      await call("list_appointments", { from: MONDAY, days: 7 }),
      await call("find_patients", { query: "Lia" }),
      await call("list_messages"),
    ];
    expect(seen[0]!.data.appointments).toContainEqual(expect.objectContaining({ hasSentAnswers: true }));
    for (const { text } of seen) expect(text).not.toMatch(/losartana|eat_better|11900000001|90000-0001/);
  });

  it("pedido incompleto volta com o que fazer", async () => {
    const { call } = await openClient(await connect());
    const visit = { kind: "first", mode: "in_person", day: MONDAY, start: "09:00" };
    expect(await call("book_appointment", visit)).toMatchObject({
      isError: true,
      text: connectorTools.errors.choose_patient,
    });
    expect((await call("book_appointment", { ...visit, name: "Ana", phone: "1" })).isError).toBe(true);
    expect((await call("list_appointments", { from: "2027-02-31" })).isError).toBe(true);
    expect(
      (await call("set_appointment_status", { appointmentId: crypto.randomUUID(), status: "cancelled" })).text,
    ).toBe(connectorTools.errors.not_found);
  });

  it("chave inventada, página de outro site e endereço trocado não passam", async () => {
    const call = (headers: Record<string, string>) =>
      callMcp(post(MCP, "{}", { host: "agenda.example.com", ...headers })).then(({ status }) => status);
    expect(await call({ authorization: "Bearer inventada" })).toBe(401);
    const token = await connect();
    expect(await call({ authorization: `Bearer ${token}`, origin: "https://invasor.com" })).toBe(403);
    expect(await call({ authorization: `Bearer ${token}`, host: "invasor.com" })).toBe(403);
  });

  it("desligou nos ajustes, a chamada seguinte já é recusada", async () => {
    const token = await connect();
    const { call } = await openClient(token);
    await staffActions.signIn({ password: PASSWORD, trustDevice: false });
    await staffActions.endOtherSessions();
    newRequest();
    await expect(call("list_messages")).rejects.toThrow();
  });

  it("registro com endereço desconhecido e troca torta são recusados no formato do padrão", async () => {
    const invalid = await register(post(MCP, JSON.stringify({ redirect_uris: ["https://invasor.com/"] })));
    expect([invalid.status, (await invalid.json()).error]).toEqual([400, "invalid_redirect_uri"]);
    expect((await register(post(MCP, "isto não é JSON"))).status).toBe(400);
    const wrongGrant = await exchange(post(MCP, "grant_type=password"));
    expect(await wrongGrant.json()).toEqual({ error: "unsupported_grant_type" });
    const wrongCode = await exchange(post(MCP, "grant_type=authorization_code&code=a"));
    expect([wrongCode.status, await wrongCode.json()]).toEqual([400, { error: "invalid_grant" }]);
  });
});
