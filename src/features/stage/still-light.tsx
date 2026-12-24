"use client";

import { useEffect, useRef, useState } from "react";
import type { Minutes } from "@/application/contracts";
import styles from "./stage.module.css";
import type { Still } from "./still";

/** No celular o painel não tem imagem: abaixo disto nada é pedido à rede. */
const DESKTOP = "(min-width: 64em) and (forced-colors: none)";

interface StillLightProps {
  /** A hora de agora, em minutos do dia. Mudou o minuto, a sombra anda um pouco. */
  minutes: Minutes;
  /** Endereço da pasta que tem `scenes/`, terminado em barra. */
  assets?: string;
  className?: string;
}

/** A mesa de marcar na luz de agora, para o painel no computador. Um quadro por minuto. */
export function StillLight({ minutes, assets = "/", className = "" }: StillLightProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [still, setStill] = useState<Still | null>(null);

  useEffect(() => {
    const desktop = matchMedia(DESKTOP);
    let current: Still | null = null;
    let gone = false;
    const update = async () => {
      if (!desktop.matches || current) return;
      const { drawStill } = await import("./still");
      if (gone || current || !canvas.current) return;
      current = drawStill(canvas.current, assets);
      setStill(current);
    };
    const start = () => void update();
    start();
    desktop.addEventListener("change", start);
    return () => {
      gone = true;
      desktop.removeEventListener("change", start);
      current?.stop();
    };
  }, [assets]);

  useEffect(() => still?.show(minutes), [still, minutes]);

  return (
    <div className={`${styles.band} ${className}`} aria-hidden="true">
      <canvas ref={canvas} className={styles.canvas} />
    </div>
  );
}
