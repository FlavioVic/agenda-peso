import type { Day, Mode, Slot, VisitKind } from "@/domain/scheduling/types";
import { kindNames, modeNames } from "./booking";
import { fullDate, longSlot } from "./format";

/** O documento que o nutricionista lê, imprime e guarda. */
export const pdf = {
  /** Aparece na aba e nas propriedades do arquivo: sem nome de paciente. */
  title: "Anamnese",
  visit: (kind: VisitKind, mode: Mode, { day, start }: Slot) =>
    `${kindNames[kind]}, ${modeNames[mode].toLowerCase()}, ${longSlot({ day, start })}`,
  sent: (day: Day) => `Enviada em ${fullDate(day)}`,
  version: (version: number) => `Versão ${version}`,
  guardian: (name: string) => `Responsável: ${name}`,
  alerts: "Atenção",
  critical: "Cuidado",
  noAlerts: "Nenhum ponto de atenção nas respostas.",
  figures: "Números",
  reported: "Informado pelo paciente",
  notAnswered: "Não respondeu",
  unanswered: (labels: string[]) => `Não respondeu: ${labels.map((label) => label.toLowerCase()).join(", ")}`,
  topics: "Perguntar na consulta",
  changes: "Mudou desde a primeira versão",
  change: ({ before, after }: { before: string | null; after: string | null }) =>
    `antes ${before ?? "sem resposta"}, agora ${after ?? "sem resposta"}`,
  notes: "Anotações",
  page: (current: number, total: number) => `Página ${current} de ${total}`,
};
