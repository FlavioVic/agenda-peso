import type { BlockRepository, SettingsRepository } from "@/application/ports";
import { bySlot } from "./order";
import type { MemoryState } from "./state";

export const createSettingsRepository = (state: MemoryState): SettingsRepository => ({
  read: async () => structuredClone(state.settings),
  async save(settings) {
    state.settings = structuredClone(settings);
  },
});

export const createBlockRepository = (state: MemoryState): BlockRepository => ({
  between: async (from, to) =>
    state.blocks
      .filter((block) => block.fromDay <= to && from <= block.toDay)
      .map((block) => ({ ...block }))
      .sort((a, b) => bySlot({ day: a.fromDay, start: a.start }, { day: b.fromDay, start: b.start })),
  async add(block) {
    state.blocks.push({ ...block });
  },
  async remove(id) {
    state.blocks = state.blocks.filter((block) => block.id !== id);
  },
  async addHolidays(year, holidays) {
    if (state.holidayYears.includes(year)) return;
    state.holidayYears.push(year);
    state.blocks.push(...holidays.map((block) => ({ ...block })));
  },
});
