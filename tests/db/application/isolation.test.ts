import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import type { StaffGateway } from "@/application/contracts";
import { createIntakePdf } from "@/application/staff-use-cases";
import { addDays } from "@/domain/scheduling/time";
import { newKey, book, LIA, send, SHRIMP, staffBooking, valueOf } from "../../unit/application/steps";
import { at, MONDAY, TODAY, type World } from "../../unit/application/world";
import { prepareTestDatabase } from "../repositories/database";
import { openPostgresWorld } from "./postgres-world";

const database = prepareTestDatabase();

interface Ids {
  appointment: string;
  patient: string;
  measurement: string;
  block: string;
  notice: string;
  session: string;
}

type Attempt = (gateway: StaffGateway, ids: Ids) => Promise<unknown>;
const tomorrow = { day: addDays(MONDAY, 1), start: at(9) };

/** Nulo é o método que não recebe id. Método novo no contrato não compila até alguém decidir aqui. */
const ATTEMPTS: Record<keyof StaffGateway, Attempt | null> = {
  signIn: null,
  firstAccess: null,
  signOut: null,
  today: null,
  week: null,
  visit: (gateway, { appointment }) => gateway.visit(appointment),
  freeSlots: null,
  createAppointment: (gateway, { patient }) => gateway.createAppointment(staffBooking({ patient: { id: patient } })),
  reschedule: (gateway, { appointment }) => gateway.reschedule(appointment, tomorrow),
  setStatus: (gateway, { appointment }) => gateway.setStatus(appointment, "cancelled"),
  renewPrivateLink: (gateway, { appointment }) => gateway.renewPrivateLink(appointment),
  previewBlock: null,
  createBlock: null,
  removeBlock: (gateway, { block }) => gateway.removeBlock(block),
  settings: null,
  previewSettings: null,
  saveSettings: null,
  patients: null,
  patient: (gateway, { patient }) => gateway.patient(patient),
  updatePatient: (gateway, { patient }) => gateway.updatePatient(patient, { ...LIA, name: "Outra Pessoa" }),
  erasePatient: (gateway, { patient }) => gateway.erasePatient(patient),
  inviteBack: (gateway, { patient }) => gateway.inviteBack(patient),
  joinPatients: (gateway, { patient }) => gateway.joinPatients(patient, patient),
  separatePatient: (gateway, { patient }) => gateway.separatePatient(patient, patient),
  addMeasurements: (gateway, { patient }) =>
    gateway.addMeasurements(patient, {
      day: TODAY,
      values: [{ measureId: "weight", value: 90 }],
      method: null,
      idempotencyKey: newKey(),
    }),
  removeMeasurement: (gateway, { measurement }) => gateway.removeMeasurement(measurement),
  saveNote: (gateway, { appointment }) => gateway.saveNote(appointment, { text: "intruso", revision: 1 }),
  saveAgreement: (gateway, { appointment }) => gateway.saveAgreement(appointment, { text: "intruso", revision: 1 }),
  // Só monta o endereço. Quem abre o arquivo é a rota, conferida à parte.
  intakePdfHref: null,
  notices: null,
  prepareMessage: (gateway, { appointment }) => gateway.prepareMessage(appointment, "link"),
  sendNow: (gateway, { appointment }) => gateway.sendNow(appointment, "link"),
  sending: null,
  markNotice: (gateway, { notice }) => gateway.markNotice(notice, "dismissed"),
  security: null,
  beginTotp: null,
  confirmTotp: null,
  disableTotp: null,
  endSession: (gateway, { session }) => gateway.endSession(session),
  endOtherSessions: null,
  changePassword: null,
  createRecoveryCodes: null,
  recoverPassword: null,
  connectorRequest: null,
  allowConnector: null,
  recentAccess: null,
};

/** Um consultório com uma linha de cada coisa que tem id. */
async function fill(world: World): Promise<Ids> {
  const { gateway } = await world.staff();
  const { id: appointment, gateway: phone } = await book(world);
  await send(phone, SHRIMP);
  valueOf(await gateway.saveNote(appointment, { text: "dele", revision: 0 }));
  const { patient } = (await gateway.visit(appointment))!.appointment;
  const values = [{ measureId: "weight", value: 71.4 }];
  valueOf(await gateway.addMeasurements(patient.id, { day: TODAY, values, method: null, idempotencyKey: newKey() }));
  const period = { fromDay: MONDAY, toDay: MONDAY, start: at(14), end: at(18), reason: "Curso" };
  const block = valueOf(await gateway.createBlock({ ...period, keepAppointments: true, idempotencyKey: newKey() })).id;
  const [measurement] = (await gateway.patient(patient.id))!.measures.flatMap(({ points }) => points);
  const [notice] = await gateway.notices();
  const [session] = (await gateway.security()).sessions;
  return {
    appointment,
    patient: patient.id,
    measurement: measurement!.id,
    block,
    notice: notice!.id,
    session: session!.id,
  };
}

/** Tudo o que o dono enxerga. O que a tentativa tivesse mudado apareceria aqui. */
const everythingOf = async (gateway: StaffGateway, { appointment, patient }: Ids) => ({
  week: await gateway.week(MONDAY),
  visit: await gateway.visit(appointment),
  patient: await gateway.patient(patient),
  notices: await gateway.notices(),
  sessions: (await gateway.security()).sessions,
});

const outcomeOf = (attempt: Promise<unknown>) =>
  attempt.then(
    (value) => ({ value }),
    (error: Error) => ({ error: `${error.name}: ${error.message}` }),
  );

describe("dois consultórios no mesmo banco", () => {
  let owner: StaffGateway;
  let foreign: Ids;
  let intruder: Awaited<ReturnType<World["staff"]>>;
  let intruderWorld: World;

  beforeAll(async () => {
    const ownerWorld = await openPostgresWorld(database);
    foreign = await fill(ownerWorld);
    owner = (await ownerWorld.staff()).gateway;
    intruderWorld = await openPostgresWorld(database);
    await fill(intruderWorld);
    intruder = await intruderWorld.staff();
  });

  const nobody = (): Ids => {
    const id = randomUUID();
    return { appointment: id, patient: id, measurement: id, block: id, notice: id, session: id };
  };

  it.each(Object.entries(ATTEMPTS).flatMap(([name, attempt]) => (attempt ? [[name, attempt] as const] : [])))(
    "%s com o id do outro responde igual a id que não existe, e nada muda lá",
    async (_name, attempt) => {
      const before = await everythingOf(owner, foreign);
      const refused = await outcomeOf(attempt(intruder.gateway, foreign));
      expect(refused).toEqual(await outcomeOf(attempt(intruder.gateway, nobody())));
      expect(await everythingOf(owner, foreign)).toEqual(before);
    },
  );

  it("o PDF do outro também não existe", async () => {
    const pdf = createIntakePdf(intruderWorld.deps, intruder.session, { requireTotp: false });
    expect(await pdf(foreign.appointment)).toBeNull();
  });

  it("nenhuma lista mistura os dois", async () => {
    const [visit] = (await intruder.gateway.week(MONDAY)).days[0]!.items;
    expect(visit!.id).not.toBe(foreign.appointment);
    expect(await intruder.gateway.patients("")).toHaveLength(1);
    const seen = JSON.stringify([
      await intruder.gateway.today(MONDAY),
      await intruder.gateway.patients(""),
      await intruder.gateway.notices(),
      await intruder.gateway.recentAccess(),
      await intruder.gateway.security(),
    ]);
    for (const id of Object.values(foreign)) expect(seen).not.toContain(id);
  });
});
