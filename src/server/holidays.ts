import { nationalHolidays } from "@/domain/scheduling/holidays";
import { DAY_MINUTES, type Day, fromInstant } from "@/domain/scheduling/time";
import type { Executor } from "./db/queries";
import { blocks, holidayYears } from "./db/schema";

const YEARS_AHEAD = 2;

/**
 * Cria os bloqueios de feriado de cada ano uma única vez, quando a agenda chega perto dele.
 * Lembrar os anos já criados permite ao nutricionista remover um feriado sem ele voltar.
 */
export async function ensureHolidays(tx: Executor, untilDay: Day, now = new Date()) {
  const today = fromInstant(now).day;
  const firstYear = Number(today.slice(0, 4));
  const lastYear = Math.min(Number(untilDay.slice(0, 4)), firstYear + YEARS_AHEAD);
  const known = new Set((await tx.select().from(holidayYears)).map((row) => row.year));
  for (let year = firstYear; year <= lastYear; year++) {
    if (known.has(year)) continue;
    // Os dois passos vão em uma transação: um ano não pode ficar marcado sem os seus feriados.
    await tx.transaction(async (inner) => {
      const claimed = await inner.insert(holidayYears).values({ year }).onConflictDoNothing().returning();
      const upcoming = nationalHolidays(year).filter(({ day }) => day >= today);
      if (claimed.length === 0 || upcoming.length === 0) return;
      await inner.insert(blocks).values(
        upcoming.map(({ day, name }) => ({
          fromDay: day,
          toDay: day,
          startMinute: 0,
          endMinute: DAY_MINUTES,
          reason: `Feriado: ${name}`,
        })),
      );
    });
  }
}
