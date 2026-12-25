import { and, asc, eq, gte, lte } from "drizzle-orm";
import type { BlockRepository, NewBlock } from "@/application/ports";
import type { Block } from "@/domain/scheduling/types";
import { blocks, holidayYears } from "../schema";
import type { Scope } from "./scope";

const fields = {
  id: blocks.id,
  fromDay: blocks.fromDay,
  toDay: blocks.toDay,
  start: blocks.startMinute,
  end: blocks.endMinute,
  reason: blocks.reason,
  source: blocks.source,
};

export function createBlockRepository({ tx, professionalId }: Scope): BlockRepository {
  const toRow = ({ start, end, ...block }: Block | NewBlock) => ({
    ...block,
    professionalId,
    startMinute: start,
    endMinute: end,
  });

  return {
    between: (from, to) =>
      tx
        .select(fields)
        .from(blocks)
        .where(and(eq(blocks.professionalId, professionalId), lte(blocks.fromDay, to), gte(blocks.toDay, from)))
        .orderBy(asc(blocks.fromDay), asc(blocks.startMinute)),

    async findByKey(key) {
      const [block] = await tx
        .select(fields)
        .from(blocks)
        .where(and(eq(blocks.professionalId, professionalId), eq(blocks.idempotencyKey, key)));
      return block ?? null;
    },

    async add(block) {
      await tx.insert(blocks).values(toRow(block));
    },

    async remove(id) {
      await tx.delete(blocks).where(and(eq(blocks.professionalId, professionalId), eq(blocks.id, id)));
    },

    async addHolidays(year, holidays) {
      const added = await tx
        .insert(holidayYears)
        .values({ professionalId, year })
        .onConflictDoNothing()
        .returning({ year: holidayYears.year });
      if (added.length > 0 && holidays.length > 0) await tx.insert(blocks).values(holidays.map(toRow));
    },
  };
}
