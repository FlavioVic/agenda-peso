import { expect, it } from "vitest";
import { InvalidRequest } from "@/application/shared/request";
import { PATIENT_NOTICE_KINDS } from "@/domain/notices/types";
import { addDays } from "@/domain/scheduling/time";
import { book } from "../../unit/application/steps";
import { at, MONDAY } from "../../unit/application/world";
import { prepareTestDatabase } from "../repositories/database";
import { openPostgresWorld } from "./postgres-world";

const database = prepareTestDatabase();

// Só o banco apaga cadastro, por script. Por isso este caso não está na bateria dos dois ambientes.
it("consulta de cadastro apagado ainda abre, mas não volta para a agenda nem ganha link ou anotação", async () => {
  const world = await openPostgresWorld(database);
  const { gateway: staff } = await world.staff();
  const { id } = await book(world);
  const { patient } = (await staff.visit(id))!.appointment;
  await database.owner`select erase_patient(${patient.id}, 'request')`;

  const slot = { day: addDays(MONDAY, 1), start: at(9) };
  expect(await staff.reschedule(id, slot)).toEqual({ ok: false, error: "not_found" });
  await expect(staff.renewPrivateLink(id)).rejects.toBeInstanceOf(InvalidRequest);
  await expect(staff.saveNote(id, { text: "Ligou", revision: 0 })).rejects.toBeInstanceOf(InvalidRequest);

  for (const kind of PATIENT_NOTICE_KINDS) {
    expect(await staff.prepareMessage(id, kind), kind).toEqual({ ok: false, error: "not_found" });
  }

  expect(await staff.visit(id)).toMatchObject({
    appointment: { status: "cancelled", patient: { name: "Cadastro apagado", phone: "" } },
    note: { text: "", revision: 0 },
  });
  expect((await staff.week(MONDAY)).days.flatMap(({ items }) => items)).toEqual([]);
  expect(await world.read(({ tokens }) => tokens.active(id, world.clock.now()))).toEqual([]);
});
