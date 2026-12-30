import { beforeEach, describe, expect, it, vi } from "vitest";
import { newRequest, request } from "./next-stub";
import { clock, server } from "./server-stub";
import * as patientActions from "@/app/_server/patient-actions";
import * as actions from "@/app/_server/staff-actions";
import { log } from "@/infrastructure/log";
import { settings } from "../application/world";
import { booking } from "../application/steps";

const PASSWORD = "cinco jacas na varanda";
const SESSION = "__Host-ap_equipe";
/** Valem antes de entrar. Todas as outras, inclusive a que alguém criar amanhã, precisam de sessão. */
const OPEN = ["signIn", "firstAccess", "signOut", "recoverPassword"];

const guarded = Object.entries(actions).filter(([name]) => !OPEN.includes(name)) as [
  string,
  (...input: unknown[]) => Promise<unknown>,
][];

async function signIn() {
  newRequest();
  expect(await actions.signIn({ password: PASSWORD, trustDevice: false })).toEqual({
    value: { ok: true, value: "signed_in" },
  });
  return request.cookies.get(SESSION)!.value;
}

beforeEach(async () => {
  const { unitOfWork, passwords } = server.dependencies;
  const passwordHash = await passwords.hash(PASSWORD);
  await unitOfWork.run(async (repositories) => {
    await repositories.settings.save(settings);
    await repositories.account.update({ passwordHash });
  });
});

describe("toda ação do painel recusa quem não entrou", () => {
  it("a lista vem do arquivo, e tem o painel inteiro", () => expect(guarded.length).toBeGreaterThan(25));

  it.each(guarded)("%s, sem cookie", async (_, action) => {
    newRequest();
    expect(await action()).toEqual({ refusal: "signed_out" });
  });

  it("com cookie vencido", async () => {
    const session = await signIn();
    clock.advance(31);
    for (const [name, action] of guarded) {
      newRequest({ cookies: { [SESSION]: session } });
      expect(await action(), name).toEqual({ refusal: "signed_out" });
    }
  });

  it("com o cookie de paciente no lugar do da equipe", async () => {
    newRequest();
    await patientActions.book(booking());
    const link = request.cookies.get("__Host-ap_consulta")!.value;
    expect(link.length).toBeGreaterThan(20);
    for (const [name, action] of guarded) {
      newRequest({ cookies: { [SESSION]: link, "__Host-ap_consulta": link } });
      expect(await action(), name).toEqual({ refusal: "signed_out" });
    }
  });
});

describe("cookies", () => {
  it("entrar grava os dois com o que a tabela 3.2 pede; sair apaga com os mesmos atributos", async () => {
    await signIn();
    const shared = { httpOnly: true, secure: true, sameSite: "lax", path: "/" };
    expect([...request.cookies.keys()].toSorted()).toEqual(["__Host-ap_conhecido", SESSION]);
    for (const { attributes } of request.cookies.values()) expect(attributes).toMatchObject(shared);
    await actions.signOut();
    expect(request.cookies.get(SESSION)).toEqual({ value: "", attributes: { ...shared, maxAge: 0 } });
    expect(await actions.today()).toEqual({ refusal: "signed_out" });
  });

  it("cookie de aparelho com uma letra trocada volta a ser desconhecido", async () => {
    await signIn();
    const known = request.cookies.get("__Host-ap_conhecido")!.value;
    expect(server.deviceSigner.read(known)).not.toBeNull();
    expect(server.deviceSigner.read(`x${known.slice(1)}`)).toBeNull();
  });

  it("em localhost, sem HTTPS, saem sem o prefixo que exige Secure", async () => {
    const { environment } = server;
    environment.isSecure = false;
    newRequest();
    await actions.signIn({ password: PASSWORD, trustDevice: false });
    environment.isSecure = true;
    expect([...request.cookies.keys()].toSorted()).toEqual(["ap_conhecido", "ap_equipe"]);
  });
});

describe("o que a ação devolve", () => {
  it("pedido fora do formato e pedidos demais voltam com nome; a mensagem fica aqui", async () => {
    newRequest({ cookies: { [SESSION]: await signIn() } });
    expect(await actions.week("ontem" as string)).toEqual({ refusal: "invalid_request" });
    newRequest({ headers: { "x-forwarded-for": "203.0.113.9" } });
    for (let visit = 0; visit < 60; visit++) await patientActions.bookingOptions();
    expect(await patientActions.bookingOptions()).toEqual({ refusal: "too_many_requests" });
  });

  it("a linha do log leva o mesmo número que a trilha de acesso", async () => {
    const requestId = "5fc0c729-2961-4dc6-9ed4-307d96d7553f";
    newRequest({ cookies: { [SESSION]: await signIn() }, headers: { "x-request-id": requestId } });
    vi.mocked(log).mockClear();
    await actions.changePassword({ current: "chute", next: PASSWORD });
    expect(log).toHaveBeenCalledWith(expect.objectContaining({ route: "changePassword", requestId }));
    const [entry] = await server.dependencies.unitOfWork.run(({ audit }) => audit.recent(1));
    expect(entry).toMatchObject({ action: "password_changed", outcome: "denied", requestId });
  });

  it("o que alguém de fora escreve no número do pedido não entra no log nem na trilha, que não se apaga", async () => {
    newRequest({ headers: { "x-request-id": "Lívia Prado 11 99999-0000" } });
    vi.mocked(log).mockClear();
    await actions.patient("9e4da000-0000-4000-8001-000000000003");
    expect(JSON.stringify(vi.mocked(log).mock.calls)).not.toContain("Lívia");
    const [entry] = await server.dependencies.unitOfWork.run(({ audit }) => audit.recent(1));
    expect(entry).toMatchObject({ action: "patient_read", outcome: "denied" });
    expect(entry!.requestId).not.toContain("Lívia");
  });
});
