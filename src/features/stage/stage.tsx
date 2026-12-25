"use client";

import { useEffect, type ReactNode } from "react";
import { layerPath, nearestKey, orEmpty, posterKey, sceneInfo, type Layer, type SceneInfo } from "./catalog";
import { FRAMING_QUERY, type Orientation } from "./framing";
import { useStageEngine, useStageView } from "./stage-root";
import styles from "./stage.module.css";
import type { StageState } from "./types";

export interface StageProps {
  /** O que a mesa mostra enquanto esta tela está aberta. */
  state: StageState;
  /** A tela provável depois desta. A cena dela vem enquanto a pessoa responde. */
  next?: StageState | undefined;
  children?: ReactNode;
}

const ORIENTATIONS: readonly Orientation[] = ["landscape", "portrait"];
const BLANK = "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==";

/**
 * Declara a cena da tela. Quem desenha é o `StageRoot`. Use fora de qualquer elemento posicionado ou transformado: o
 * pôster se prende ao `StageRoot`, no mesmo lugar do canvas.
 */
export function Stage({ state, next, children }: StageProps) {
  const engine = useStageEngine();
  const view = useStageView(engine);

  useEffect(() => engine.show(state, next ?? null));
  useEffect(() => () => engine.leave(), [engine]);

  return (
    <>
      {(view === "loading" || view === "poster") && (
        <Poster state={orEmpty(state)} assets={engine.assets} first={view === "loading"} />
      )}
      {children}
    </>
  );
}

function Poster({ state, assets, first }: { state: StageState; assets: string; first: boolean }) {
  const info = sceneInfo(state.scene);
  if (!info) return null;
  const path = (orientation: Orientation, layer: Layer) => assets + layerPath(state.scene, orientation, layer);
  return (
    <>
      <picture className={`${styles.layer} ${styles.poster}`} key={state.scene}>
        {ORIENTATIONS.map((orientation) => (
          <source key={orientation} media={FRAMING_QUERY[orientation]} srcSet={path(orientation, "poster")} />
        ))}
        <img src={BLANK} alt="" fetchPriority="high" />
      </picture>
      {first &&
        ORIENTATIONS.flatMap((orientation) =>
          firstLayers(info, orientation, state.minutes).map((layer) => {
            const href = path(orientation, layer);
            return (
              <link
                key={href}
                rel="preload"
                as="fetch"
                crossOrigin="anonymous"
                href={href}
                media={FRAMING_QUERY[orientation]}
              />
            );
          }),
        )}
    </>
  );
}

/** O que a mesa precisa para acender: a hora da tela e a do pôster, de onde o sol sai na primeira visita. */
function firstLayers(info: SceneInfo, orientation: Orientation, minutes: number): Layer[] {
  const keys = new Set([posterKey(info), nearestKey(info, minutes)]);
  return ["amb", "height", ...[...keys].map((key) => ({ key }))];
}
