import type { Dependencies, StaffSession } from "@/application/ports";
import { id as idSchema } from "@/application/shared/schemas";
import type { AuditAction } from "@/domain/audit";
import { AccessDenied } from "./sessions";
import { trailEntry } from "./trail";

/** A trilha não se apaga, e quem está do lado de fora não pode enchê-la. Cinco linhas já contam a história. */
const PER_ADDRESS = { max: 5, windowSeconds: 900 };

/** Tentar ler prontuário sem estar dentro também é fato para "Últimos acessos". */
export const recordRefusedReads =
  (deps: Pick<Dependencies, "unitOfWork" | "clock" | "ids" | "limiter">, { origin }: StaffSession) =>
  <Output>(
    action: Extract<AuditAction, "intake_read" | "patient_read" | "patient_exported" | "intake_pdf">,
    read: (id: string) => Promise<Output>,
  ) =>
  async (id: string): Promise<Output> => {
    try {
      return await read(id);
    } catch (error) {
      const isRefused = error instanceof AccessDenied;
      if (isRefused && (await deps.limiter.hit(`refusedRead:${origin.address}`, PER_ADDRESS)).allowed) {
        const type = action.startsWith("patient_") ? "patient" : "appointment";
        const subject = { type, id: idSchema.safeParse(id).data ?? null } as const;
        const reader = { actor: "professional", sessionId: null, requestId: origin.requestId } as const;
        const entry = trailEntry(deps, reader, { action, subject, outcome: "denied" });
        await deps.unitOfWork.run(({ audit }) => audit.append(entry));
      }
      throw error;
    }
  };
