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
  | "bowel"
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

export interface StageState {
  scene: SceneId;
  /** Hora da luz. */
  minutes: Minutes;
  /** Objetos que a resposta pôs na mesa. */
  cells?: string[];
  mood?: "calm" | "restless";
  /** Sequência curta que toca uma vez ao entrar neste estado. */
  play?: "settle" | "roll" | "blow-out";
  direction?: "forward" | "back";
}
