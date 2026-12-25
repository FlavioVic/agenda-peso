import type { Slot } from "@/application/contracts";
import { compareSlots } from "@/domain/scheduling/time";

/** Atravessa de "Mudar o horário" para "Sua consulta", que são duas páginas: só existe na memória desta aba. */
let moved: Slot | null = null;

export const rememberMove = (slot: Slot) => {
  moved = slot;
};
export const wasMovedTo = (slot: Slot) => moved !== null && compareSlots(moved, slot) === 0;
export const forgetMove = () => {
  moved = null;
};
