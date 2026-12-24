import { beforeEach, describe, expect, it, vi } from "vitest";
import { newRequest, request } from "./next-stub";
import { clock, server } from "./server-stub";
import * as patientActions from "@/app/_server/patient-actions";
import * as staffActions from "@/app/_server/staff-actions";
import { GET as getCalendar } from "@/app/(table)/(patient)/consulta/calendario/route";
import { POST as dispatch } from "@/app/api/avisos/despachar/route";
import { GET as getPdf } from "@/app/painel/consultas/[id]/pdf/route";
import { ANSWERS, booking } from "../application/steps";
import { at, settings } from "../application/world";

const PASSWORD = "cinco jacas na varanda";
const pdfOf = (id: string) => getPdf(new Request("https://agenda.example.com/"), { params: Promise.resolve({ id }) });

beforeEach(async () => {
  const passwordHash = await server.dependencies.passwords.hash(PASSWORD);
  await server.dependencies.unitOfWork.run(async (repositories) => {
    await repositories.settings.save(settings);
    await repositories.account.update({ passwordHash });
  });
  newRequest();
});

/** Marca, aceita e responde, e devolve o id que só o painel conhece. */
async function answeredVisit(start = at(10)) {
  const input = booking({ start });
  await patientActions.book(input);
  const state = await patientActions.intake();
  if (!("value" in state) || !state.value.ok) throw new Error("A anamnese não abriu.");
  await patientActions.acceptConsent(state.value.value.consent.version);
  await patientActions.submitIntake({ answers: ANSWERS, revision: 0 });
  const patientCookies = request.cookies;
  const visit = await server.dependencies.unitOfWork.run(({ appointments }) =>
    appointments.findByKey(input.idempotencyKey),
  );
  return { id: visit!.id, patientCookies };
}

describe("arquivos", () => {
  it("o calendário baixa com nome neutro e sem o link; sem consulta, não há arquivo", async () => {
    expect((await getCalendar()).status).toBe(404);
    const { patientCookies } = await answeredVisit();
    const calendar = await getCalendar();
    expect(calendar.status).toBe(200);
    expect(calendar.headers.get("content-disposition")).toBe('attachment; filename="consulta.ics"');
    expect(calendar.headers.get("cache-control")).toBe("private, no-store");
    expect(await calendar.text()).not.toContain(patientCookies.get("__Host-ap_consulta")!.value);
  });

  it("o PDF confere a sessão ele mesmo, e não leva o nome da pessoa no do arquivo", async () => {
    const { id } = await answeredVisit(at(14));
    const refused = await pdfOf(id);
    expect(refused.status).toBe(401);
    expect(refused.headers.get("refresh")).toContain("/entrar?depois=");

    newRequest();
    await staffActions.signIn({ password: PASSWORD, trustDevice: false });
    const pdf = await pdfOf(id);
    expect(pdf.status).toBe(200);
    expect(pdf.headers.get("content-disposition")).toMatch(
      /^inline; filename="anamnese-\d{4}-\d{2}-\d{2}-\d{4}\.pdf"$/,
    );
    expect((await pdfOf("nada")).status).toBe(404);
    for (let copy = 0; copy < 60; copy++) await pdfOf(id);
    const tooMany = await pdfOf(id);
    expect(tooMany.status).toBe(429);
    expect(Number(tooMany.headers.get("retry-after"))).toBeGreaterThan(0);
  });
});

describe("tarefa agendada", () => {
  const call = (secret?: string) => {
    newRequest({ headers: { "x-forwarded-for": "203.0.113.7" } });
    const headers = secret === undefined ? {} : { authorization: `Bearer ${secret}` };
    return dispatch(new Request("https://agenda.example.com/api/avisos/despachar", { method: "POST", headers }));
  };
  const secret = server.environment.keys.schedulerSecret.toString("hex");

  it("com o segredo, manda o que venceu e limpa uma vez por dia", async () => {
    expect(await (await call(secret)).json()).toMatchObject({ purged: true });
    expect(await (await call(secret)).json()).toMatchObject({ purged: false });
    expect(server.purge).toHaveBeenCalledTimes(1);
    clock.advance(24 * 60 + 1);
    expect(await (await call(secret)).json()).toMatchObject({ purged: true });
    // Limpeza que falhou não gasta o dia.
    clock.advance(24 * 60 + 1);
    vi.mocked(server.purge).mockRejectedValueOnce(new Error("banco fora"));
    expect(await (await call(secret)).json()).toMatchObject({ purged: false });
    expect(await (await call(secret)).json()).toMatchObject({ purged: true });
  });

  it("sem ele, com outro ou depois de cinco erros, 401", async () => {
    expect((await call()).status).toBe(401);
    for (const wrong of ["", secret.slice(1), `${secret}0`, "x"]) expect((await call(wrong)).status).toBe(401);
    expect((await call(secret)).status).toBe(401);
    clock.advance(16);
    expect((await call(secret)).status).toBe(200);
  });
});
