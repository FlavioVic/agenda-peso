import type { IntakeReport, IntakeSummary } from "@/domain/intake/types";
import type { ReplyIntent } from "@/domain/notices/types";
import type { VisitKind } from "@/domain/scheduling/types";

/** O que a IA recebe. Sem nome, telefone, nome do responsável nem data: nada disso muda a leitura. */
export interface SummaryRequest {
  kind: VisitKind;
  report: Omit<IntakeReport, "guardianName">;
}

/** Só lê e resume. Quem decide e quem grava é sempre o caso de uso. Lança quando o modelo não responde. */
export interface Assistant {
  summarize(request: SummaryRequest): Promise<IntakeSummary>;
  /** Na dúvida, `other`: a pessoa é mandada para quem atende. */
  readReply(text: string): Promise<ReplyIntent>;
}
