import type { Minutes } from "@/application/contracts";

/** Uma cena é uma pasta em `public/scenes`. */
export type SceneId =
  | "booking"
  | "booked"
  | "consent"
  | "goals"
  | "birth"
  | "obstacles"
  | "measures"
  | "conditions"
  | "medication"
  | "allergy"
  | "pattern"
  | "activity"
  | "day-morning"
  | "day-lunch"
  | "day-afternoon"
  | "day-evening"
  | "sleep"
  | "message"
  | "done"
  | "sign-in"
  | "empty";

/** Objeto que a resposta põe na mesa ou tira dela. */
export type CellId = "goals-1" | "goals-2" | "capsules" | "cup" | "rope" | "clock";

export interface StageState {
  scene: SceneId;
  /** Hora da luz. */
  minutes: Minutes;
  /** Objetos que a resposta pôs na mesa. */
  cells?: CellId[];
  mood?: "calm" | "restless";
  /** Sequência curta que toca uma vez ao entrar neste estado. */
  play?: "settle" | "blow-out";
  direction?: "forward" | "back";
}
