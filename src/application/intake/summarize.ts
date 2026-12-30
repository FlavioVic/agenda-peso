import { trailEntry } from "@/application/access/trail";
import type { Dependencies, SummaryRequest } from "@/application/ports";
import { attempt } from "@/application/shared/limits";
import { readIntake } from "@/application/shared/read-intake";
import { AI_CONSENT_SINCE } from "@/content/consent";
import { slotAt } from "@/domain/scheduling/time";

type SummaryDependencies = Pick<Dependencies, "unitOfWork" | "clock" | "ids" | "limiter" | "assistant">;

/**
 * Pede à IA um resumo de cada anamnese que ainda não tem, da consulta mais próxima para a mais distante. Só as de quem
 * aceitou o texto que fala disso, e sem nome, telefone nem nome do responsável.
 *
 * Roda logo depois de o paciente enviar e outra vez todo dia, então o que falhou se refaz sozinho.
 */
export async function summarizeIntakes(
  deps: SummaryDependencies,
  onError: (error: unknown) => void = () => {},
): Promise<number> {
  const { unitOfWork, clock, limiter, assistant } = deps;
  if (!assistant) return 0;
  const today = slotAt(clock.now()).day;
  const waiting = await unitOfWork.run(({ intakes }) =>
    intakes.withoutSummary({ from: today, consentedSince: AI_CONSENT_SINCE }),
  );
  let written = 0;
  for (const { appointmentId, version } of waiting) {
    // Primeiro o da versão: a que já tentou três vezes não pode gastar o teto das outras.
    const own = await attempt(limiter, [["summary", `${appointmentId}:${version}`]]);
    if (!own.allowed) continue;
    if (!(await attempt(limiter, [["assistant", "practice"]])).allowed) {
      await own.giveBack();
      break;
    }
    try {
      const request = await readForSummary(deps, appointmentId, version);
      if (!request) continue;
      const summary = await assistant.summarize(request);
      await unitOfWork.run(({ intakes }) =>
        intakes.addSummary({ appointmentId, version, summary, createdAt: clock.now() }),
      );
      written++;
    } catch (error) {
      onError(error);
    }
  }
  return written;
}

/** A linha na trilha vai na mesma transação da leitura: sem ela, a resposta não sai daqui. */
const readForSummary = (
  deps: SummaryDependencies,
  appointmentId: string,
  version: number,
): Promise<SummaryRequest | null> =>
  deps.unitOfWork.run(async (repositories) => {
    const appointment = await repositories.appointments.find(appointmentId);
    const [latest] = appointment ? (await readIntake(repositories, appointment, deps.clock.now())).own : [];
    if (!appointment || latest?.version !== version) return null;
    const reader = { actor: "system", sessionId: null, requestId: "summary" } as const;
    const subject = { type: "appointment", id: appointmentId } as const;
    await repositories.audit.append(
      trailEntry(deps, reader, { action: "summary_written", subject, intakeVersion: version }),
    );
    const { guardianName: _guardianName, ...report } = latest;
    return { kind: appointment.kind, report };
  });
