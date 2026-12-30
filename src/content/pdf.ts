import type { AppointmentStatus, Day } from "@/domain/scheduling/types";
import { fullDate } from "./format";

/** O documento que o nutricionista lê, imprime e guarda. */
export const pdf = {
  /** Aparece na aba e nas propriedades do arquivo: sem nome de paciente. */
  title: "Anamnese",
  sent: (day: Day) => `Enviada em ${fullDate(day)}`,
  version: (version: number) => `Versão ${version}`,
  guardian: (name: string) => `Responsável: ${name}`,
  alerts: "Atenção",
  critical: "Cuidado",
  noAlerts: "Nenhum ponto de atenção nas respostas.",
  figures: "Números",
  notAnswered: "Não respondeu",
  unanswered: (labels: string[]) => `Não respondeu: ${labels.map((label) => label.toLowerCase()).join(", ")}`,
  topics: "Perguntar na consulta",
  changes: "Mudou desde a primeira versão",
  change: ({ before, after }: { before: string | null; after: string | null }) =>
    `antes ${before ?? "sem resposta"}, agora ${after ?? "sem resposta"}`,
  notes: "Anotações",
  page: (current: number, total: number) => `Página ${current} de ${total}`,

  /** A ficha inteira, que o paciente pode pedir. */
  record: {
    title: "Ficha",
    takenOn: (day: Day) => `Cópia de ${fullDate(day)}`,
    visits: "Consultas",
    measures: "Medidas",
    status: {
      confirmed: "Marcada.",
      completed: "Veio.",
      no_show: "Faltou.",
      cancelled: "Cancelada.",
    } satisfies Record<AppointmentStatus, string>,
    answersApart: "As respostas estão em outra folha.",
    agreed: "Ficou combinado",
    note: "Anotações do nutricionista",
  },
};
