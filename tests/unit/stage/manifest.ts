const day = [...Array.from({ length: 23 }, (_, index) => 420 + 30 * index), "lamp"];
const rect = [0, 0, 8, 8];
export const MANIFEST = {
  booking: { keys: day },
  goals: {
    keys: [480],
    cells: { portrait: { "goals-1": rect, "goals-2": rect }, landscape: { "goals-1": rect, "goals-2": rect } },
  },
  consent: { keys: [420] },
  birth: { keys: [540], glow: true, opening: 0.3 },
  obstacles: { keys: [600] },
  sleep: { keys: ["lamp"] },
  empty: { keys: [1020] },
};
