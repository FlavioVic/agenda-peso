import type { Minutes } from "@/application/contracts";

/** "8", "8h", "830", "8:30" e "8h30" são a mesma hora. Nulo quando não dá para saber. */
export function readClock(typed: string): Minutes | null {
  const match = /^\s*(\d{1,2})\s*(?:h|:|\.)?\s*(\d{2})?\s*$/i.exec(typed);
  if (!match) return null;
  const [hours, minutes] = [Number(match[1]), Number(match[2] ?? 0)];
  return hours <= 24 && minutes < 60 && hours * 60 + minutes <= 1440 ? hours * 60 + minutes : null;
}
