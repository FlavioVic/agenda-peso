import type { ReactNode } from "react";
import type { StageState } from "./types";

export interface StageProps {
  state: StageState;
  /** O elemento marcado com `data-shade` fica na sombra da janela. */
  children: ReactNode;
}

export function Stage({ state, children }: StageProps) {
  return (
    <div data-stage="ready" data-scene={state.scene}>
      {children}
    </div>
  );
}
