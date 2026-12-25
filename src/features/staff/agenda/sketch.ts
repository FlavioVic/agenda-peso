import type { BlockInput, Day, DayAgenda, Minutes } from "@/application/contracts";
import { type FitIn, fitIn } from "@/domain/scheduling/fit-in";
import { DAY_MINUTES } from "@/domain/scheduling/time";
import type { Period } from "@/domain/scheduling/types";

/** O que se está escrevendo ao lado, já desenhado na semana antes de existir. */
export type Sketch =
  | ({ type: "visit"; day: Day; name: string; collides: boolean } & Period)
  | ({ type: "block" } & Pick<BlockInput, "fromDay" | "toDay" | "start" | "end">);

export const sketchOn = (sketch: Sketch | null, day: Day) => {
  if (!sketch) return null;
  const isHere = sketch.type === "visit" ? sketch.day === day : sketch.fromDay <= day && day <= sketch.toDay;
  return isHere ? sketch : null;
};

const NOTHING: FitIn = { collides: false, crosses: [] };

/** O que o encaixe atravessa. Dia que não está à vista não tem com o que comparar: quem confere é o servidor. */
export function checkFitIn(days: DayAgenda[], day: Day, visit: Period, buffer: Minutes, ignoreId?: string) {
  const agenda = days.find((option) => option.day === day);
  if (!agenda) return NOTHING;
  const found = fitIn(agenda, visit, buffer, ignoreId);
  // Passar da meia-noite é outra agenda, e o servidor recusa igual.
  return visit.end > DAY_MINUTES ? { ...found, collides: true } : found;
}
