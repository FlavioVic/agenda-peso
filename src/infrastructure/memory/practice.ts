import type { BlockRepository, SettingsRepository } from "@/application/ports";
import type { Block } from "@/domain/scheduling/types";
import { bySlot } from "./order";
import type { BlockRow, MemoryState } from "./state";

const read = ({ idempotencyKey: _key, ...block }: BlockRow): Block => block;

export const createSettingsRepository = (state: MemoryState): SettingsRepository => ({
  read: async () => structuredClone(state.settings),
  async save(settings) {
    state.settings = { ...structuredClone(settings), revision: state.settings.revision + 1 };
  },
});

export const createBlockRepository = (state: MemoryState): BlockRepository => ({
  between: async (from, to) =>
    state.blocks
      .filter((block) => block.fromDay <= to && from <= block.toDay)
      .map(read)
      .sort((a, b) => bySlot({ day: a.fromDay, start: a.start }, { day: b.fromDay, start: b.start })),
  async findByKey(key) {
    const row = state.blocks.find(({ idempotencyKey }) => idempotencyKey === key);
    return row ? read(row) : null;
  },
  async add(block) {
    state.blocks.push({ ...block });
  },
  async remove(id) {
    state.blocks = state.blocks.filter((block) => block.id !== id);
  },
  async addHolidays(year, holidays) {
    if (state.holidayYears.includes(year)) return;
    state.holidayYears.push(year);
    state.blocks.push(...holidays.map((block) => ({ ...block, idempotencyKey: null })));
  },
});
