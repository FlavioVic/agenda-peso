import type { AccessEntry } from "@/application/contracts";
import { slotAt } from "@/domain/scheduling/time";
import type { Day, Minutes } from "@/domain/scheduling/types";

/** O dia uma vez só, em cima; em cada linha fica a hora. A ordem que veio é a que se mostra. */
export function byDay(entries: readonly AccessEntry[]) {
  const days: { day: Day; entries: (AccessEntry & { start: Minutes })[] }[] = [];
  for (const entry of entries) {
    const { day, start } = slotAt(entry.at);
    if (days.at(-1)?.day !== day) days.push({ day, entries: [] });
    days.at(-1)?.entries.push({ ...entry, start });
  }
  return days;
}
