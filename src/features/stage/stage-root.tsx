"use client";

import { createContext, use, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { StageEngine, type StageView } from "./engine";
import styles from "./stage.module.css";

const StageContext = createContext<StageEngine | null>(null);

interface StageRootProps {
  /** Endereço da pasta que tem `scenes/`, terminado em barra. */
  assets?: string;
  /** Na primeira visita, o sol percorre o dia até a hora da tela. */
  sweeps?: boolean;
  children: ReactNode;
}

/** A mesa do produto inteiro. Fica no layout, montada uma vez: um canvas e um contexto do começo ao fim. */
export function StageRoot({ assets = "/", sweeps = true, children }: StageRootProps) {
  const [engine] = useState(() => new StageEngine({ assets, sweeps }));
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => (canvas.current ? engine.attach(canvas.current) : undefined), [engine]);

  return (
    <StageContext value={engine}>
      <div className={styles.root} data-stage="loading">
        <div className={styles.layer} aria-hidden="true">
          <canvas ref={canvas} className={styles.canvas} />
        </div>
        {children}
      </div>
    </StageContext>
  );
}

/** Para o laboratório e para `<Stage>`. As telas usam `<Stage>`. */
export function useStageEngine(): StageEngine {
  const engine = use(StageContext);
  if (!engine) throw new Error("Falta um StageRoot acima desta tela.");
  return engine;
}

export const useStageView = (engine: StageEngine): StageView =>
  useSyncExternalStore(engine.subscribe, engine.getView, () => "loading");

/** O sol vai correr nesta visita? O servidor não sabe se é a primeira: responde que sim. */
export const useOpening = (engine: StageEngine): boolean =>
  useSyncExternalStore(engine.subscribe, engine.getOpening, () => engine.options.sweeps);
