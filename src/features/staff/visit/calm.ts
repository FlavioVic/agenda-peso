import type { IntakeReport } from "@/application/contracts";
import { FIELDS } from "@/domain/intake/fields";

type Row = IntakeReport["sections"][number]["rows"][number];

/** As respostas que dizem "aqui não há nada". "Não sabe" e o silêncio não entram: esses pedem conversa. */
const NOTHING: Record<string, string> = {
  pregnancy: FIELDS.pregnancy.options.none,
  conditions: FIELDS.conditions.options.none,
  takesMedication: FIELDS.takesMedication.options.no,
  allergy: FIELDS.allergy.options.no,
  exercises: FIELDS.exercises.options.no,
};

/**
 * Como num painel de avião, o que está normal não acende: o que tem algo a dizer fica em linhas, e o que é "não" vai
 * junto numa linha só, no fim. Nada some.
 */
export function splitCalm(rows: Row[]): { telling: Row[]; calm: string | null } {
  const isCalm = ({ fieldId, value }: Row) => value !== null && NOTHING[fieldId] === value;
  const calm = rows.filter(isCalm).map(({ label, value }) => `${label}: ${value?.toLowerCase()}`);
  return { telling: rows.filter((row) => !isCalm(row)), calm: calm.length > 0 ? `${calm.join(". ")}.` : null };
}
