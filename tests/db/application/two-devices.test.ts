import { expect, test } from "vitest";
import { intake, saveDraft, submitIntake } from "@/application/intake/answer";
import type { Repositories } from "@/application/ports";
import { accept, ANSWERS, book, SHRIMP, valueOf } from "../../unit/application/steps";
import { prepareTestDatabase } from "../repositories/database";
import { openPostgresWorld } from "./postgres-world";

const database = prepareTestDatabase();

/** Uma porta que se abre de fora. */
function gate() {
  let open = () => {};
  const passed = new Promise<void>((resolve) => (open = resolve));
  return { open, passed };
}

test("o rascunho de um aparelho não atravessa o envio do outro: a alergia corrigida continua lá", async () => {
  const world = await openPostgresWorld(database);
  const { gateway, session, id } = await book(world);
  await accept(gateway);
  valueOf(await gateway.submitIntake({ answers: ANSWERS, revision: valueOf(await gateway.intake()).revision }));
  const { revision } = valueOf(await gateway.intake());

  const [arrived, held] = [gate(), gate()];
  const { unitOfWork } = world.deps;
  /** Para entre a leitura e a escrita do rascunho, com a transação aberta. */
  const pausing = ({ drafts, ...others }: Repositories): Repositories => ({
    ...others,
    drafts: {
      ...drafts,
      async save(draft) {
        arrived.open();
        await held.passed;
        return drafts.save(draft);
      },
    },
  });
  const slow = {
    ...world.deps,
    unitOfWork: {
      ...unitOfWork,
      run: <T>(work: (all: Repositories) => Promise<T>) => unitOfWork.run((all) => work(pausing(all))),
    },
  };

  const old = { answers: { ...ANSWERS, message: "tela de antes" }, screenId: "message" as const, revision };
  const drafted = saveDraft(slow, session)(old);
  await arrived.passed;
  const sent = submitIntake(world.deps, session)({ answers: SHRIMP, revision });
  // O envio tem de estar esperando a vez: sem a trava ele passaria aqui.
  expect(await Promise.race([sent, new Promise((done) => setTimeout(done, 300, "esperando"))])).toBe("esperando");
  held.open();

  expect(await drafted).toMatchObject({ ok: true });
  expect(await sent).toMatchObject({ ok: false, error: "conflict" });
  const seen = valueOf(await intake(world.deps, session)());
  valueOf(await submitIntake(world.deps, session)({ answers: SHRIMP, revision: seen.revision }));
  expect(await saveDraft(world.deps, session)(old)).toMatchObject({ ok: false, error: "conflict" });
  const kept = await world.read(({ intakes }) => intakes.ofAppointment(id));
  expect(kept.map(({ answers }) => answers.allergy).sort()).toEqual(["no", "yes"]);
  expect(valueOf(await intake(world.deps, session)()).answers).toMatchObject({ allergy: "yes" });
});

test("revisão que não cabe no inteiro do banco é pedido torto, e não erro do servidor", async () => {
  const world = await openPostgresWorld(database);
  const { id } = await book(world);
  const { gateway } = await world.staff();
  const note = { text: "a", revision: Number.MAX_SAFE_INTEGER };
  await expect(gateway.saveNote(id, note)).rejects.toMatchObject({ name: "InvalidRequest" });
});
