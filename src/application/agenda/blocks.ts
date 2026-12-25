import { z } from "zod";
import type { BlockInput, StaffGateway } from "@/application/contracts";
import { replanReminders } from "@/application/notices";
import type { AppointmentRecord, Dependencies, Repositories } from "@/application/ports";
import { id as idSchema, line } from "@/application/shared/schemas";
import { fail, ok } from "@/domain/result";
import { endsAt } from "@/domain/scheduling/appointment";
import { overlaps } from "@/domain/scheduling/periods";
import { checkBlock } from "@/domain/scheduling/rules";
import { toStaffAppointment } from "@/application/shared/staff-appointment";

const blockShape = z.object({
  fromDay: z.string(),
  toDay: z.string(),
  start: z.number(),
  end: z.number(),
  reason: line(120),
  keepAppointments: z.boolean(),
});
const blockSchema = blockShape.refine(checkBlock);
const newBlockSchema = blockShape.extend({ idempotencyKey: idSchema }).refine(checkBlock);

type Deps = Pick<Dependencies, "unitOfWork" | "clock" | "ids">;

/** As que ainda vão acontecer. Quem já foi atendido não precisa de aviso. */
async function findReached(
  { appointments }: Repositories,
  { clock }: Deps,
  { fromDay, toDay, start, end }: BlockInput,
): Promise<AppointmentRecord[]> {
  const now = clock.now();
  const inside = await appointments.between(fromDay, toDay);
  return inside.filter(
    (visit) => visit.status === "confirmed" && endsAt(visit) > now && overlaps(visit, { start, end }),
  );
}

export const previewBlock =
  (deps: Deps): StaffGateway["previewBlock"] =>
  async (input) => {
    const block = blockSchema.safeParse(input);
    if (!block.success) return [];
    return deps.unitOfWork.run(async (repositories) => {
      const { practice } = await repositories.settings.read();
      return (await findReached(repositories, deps, block.data)).map(toStaffAppointment(practice));
    });
  };

export const createBlock =
  (deps: Deps): StaffGateway["createBlock"] =>
  async (input) => {
    const parsed = newBlockSchema.safeParse(input);
    if (!parsed.success) return fail("invalid_period");
    const { keepAppointments, ...period } = parsed.data;
    return deps.unitOfWork.changeAgenda(async (repositories) => {
      if (!keepAppointments && (await findReached(repositories, deps, parsed.data)).length > 0)
        return fail("conflicts");
      // A resposta anterior se perdeu. O período pode ter mudado de lá para cá: vale o de agora, e um só.
      const repeated = await repositories.blocks.findByKey(period.idempotencyKey);
      if (repeated) await repositories.blocks.remove(repeated.id);
      const id = repeated?.id ?? deps.ids.next();
      await repositories.blocks.add({ ...period, id, source: "manual" });
      await replanReminders(repositories, deps);
      return ok({ id });
    });
  };

/** Serve também para abrir num feriado: ele não volta sozinho. */
export const removeBlock =
  (deps: Deps): StaffGateway["removeBlock"] =>
  async (id) => {
    if (!idSchema.safeParse(id).success) return;
    await deps.unitOfWork.changeAgenda(async (repositories) => {
      await repositories.blocks.remove(id);
      await replanReminders(repositories, deps);
    });
  };
