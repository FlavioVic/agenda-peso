"use client";

import { useEffect, type ReactNode } from "react";
import { hasWholeDay, layerPath, nearestKey, orEmpty, posterKey, sceneInfo, type Layer } from "./catalog";
import { FRAMING_QUERY, type Orientation } from "./framing";
import { useOpening, useStageEngine, useStageView } from "./stage-root";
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
  const opens = useOpening(engine);

  useEffect(() => engine.show(state, next ?? null));
  useEffect(() => () => engine.leave(), [engine]);

  return (
    <>
      {(view === "loading" || view === "poster") && (
        <Poster state={orEmpty(state)} assets={engine.assets} first={view === "loading"} opens={opens} />
      )}
      {children}
    </>
  );
}

interface PosterProps {
  state: StageState;
  assets: string;
  first: boolean;
  /** O sol vai correr desde o amanhecer. */
  opens: boolean;
}

function Poster({ state, assets, first, opens }: PosterProps) {
  const info = sceneInfo(state.scene);
  if (!info) return null;
  const path = (orientation: Orientation, layer: Layer) => assets + layerPath(state.scene, orientation, layer);
  const asked = nearestKey(info, state.minutes);
  const dawn = first && opens && hasWholeDay(info);
  // O pôster já mostra a hora da tela. Só quem vai ver o sol correr começa de onde ele sai.
  const shown = dawn ? posterKey(info) : asked;
  const layers: Layer[] = ["amb", "height", ...[...new Set([shown, asked])].map((key) => ({ key }))];
  return (
    <>
      <picture className={`${styles.layer} ${styles.poster}`} key={state.scene}>
        {dawn &&
          ORIENTATIONS.map((orientation) => (
            <source
              key={orientation}
              media={`${FRAMING_QUERY[orientation]} and (prefers-reduced-motion: reduce)`}
              srcSet={path(orientation, { poster: asked })}
            />
          ))}
        {ORIENTATIONS.map((orientation) => (
          <source key={orientation} media={FRAMING_QUERY[orientation]} srcSet={path(orientation, { poster: shown })} />
        ))}
        <img src={BLANK} alt="" fetchPriority="high" />
      </picture>
      {first &&
        ORIENTATIONS.flatMap((orientation) =>
          layers.map((layer) => {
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
