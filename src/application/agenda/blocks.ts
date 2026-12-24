import { z } from "zod";
import { replanReminders } from "@/application/notices";
import type { BlockInput, StaffGateway } from "@/application/contracts";
import type { AppointmentRecord, Dependencies, Repositories } from "@/application/ports";
import { id as idSchema } from "@/application/shared/schemas";
import { fail, ok } from "@/domain/result";
import { endsAt } from "@/domain/scheduling/appointment";
import { overlaps } from "@/domain/scheduling/periods";
import { checkBlock } from "@/domain/scheduling/rules";
import { toStaffAppointment } from "./staff-appointment";

const blockSchema = z
  .object({
    fromDay: z.string(),
    toDay: z.string(),
    start: z.number(),
    end: z.number(),
    reason: z.string().trim().max(120),
    keepAppointments: z.boolean(),
  })
  .refine(checkBlock);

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
    const parsed = blockSchema.safeParse(input);
    if (!parsed.success) return fail("invalid_period");
    const { keepAppointments, ...period } = parsed.data;
    return deps.unitOfWork.changeAgenda(async (repositories) => {
      if (!keepAppointments && (await findReached(repositories, deps, parsed.data)).length > 0)
        return fail("conflicts");
      const id = deps.ids.next();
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
