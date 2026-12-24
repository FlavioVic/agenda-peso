import type { Day } from "@/application/contracts";

/** O que está escrito nos três campos, como está escrito. */
export interface DateParts {
  day: string;
  month: string;
  year: string;
}

export const NO_DATE: DateParts = { day: "", month: "", year: "" };
export const PART_NAMES = ["day", "month", "year"] as const;
export type PartName = (typeof PART_NAMES)[number];

export const PART_LENGTH: Record<PartName, number> = { day: 2, month: 2, year: 4 };

export function partsOf(day: Day | null | undefined): DateParts {
  const [year = "", month = "", date = ""] = day?.split("-") ?? [];
  return { day: date, month, year };
}

/** O dia, quando os três campos estão completos. Não diz se ele existe: "2027-02-31" sai daqui e o domínio recusa. */
export const dayOf = ({ day, month, year }: DateParts): Day | null =>
  day && month && year.length === 4 ? `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}` : null;

/** "12/03/1980", "12 3 80", "1980-03-12" ou "12031980", colados em qualquer um dos campos. */
export function readPasted(text: string): DateParts | null {
  const groups = text.match(/\d+/g) ?? [];
  if (groups.length === 1 && groups[0]?.length === 8) {
    const [all] = groups;
    return { day: all.slice(0, 2), month: all.slice(2, 4), year: all.slice(4) };
  }
  if (groups.length !== 3) return null;
  const [first = "", month = "", last = ""] = groups;
  const [day, year] = first.length === 4 ? [last, first] : [first, last];
  if (day.length > 2 || month.length > 2 || year.length !== 4) return null;
  return { day: day.padStart(2, "0"), month: month.padStart(2, "0"), year };
}

/** Não cabe mais nada: dois dígitos, ou um que já não pode ser o começo de outro. "4" no dia só pode ser dia 4. */
export function isComplete(part: PartName, typed: string) {
  if (typed.length >= PART_LENGTH[part]) return true;
  const highest = { day: 3, month: 1, year: Infinity }[part];
  return typed.length === 1 && Number(typed) > highest;
}

/** Os campos que levam a marca do problema: os que faltam ou, com os três escritos, a data inteira. */
export function wrongParts(value: DateParts): readonly PartName[] {
  const missing = PART_NAMES.filter((part) => (part === "year" ? value.year.length < 4 : !value[part]));
  return missing.length > 0 ? missing : PART_NAMES;
}
