"use client";

import { useEffect, useRef, useState } from "react";
import type { Minutes } from "@/application/contracts";
import styles from "./stage.module.css";
import type { Still } from "./still";

/** Quem força as cores não tem imagem: nada é pedido à rede. */
const PICTURES = "(forced-colors: none)";

interface StillLightProps {
  /** A hora da luz, em minutos do dia. Mudou pouco, a sombra anda; mudou muito, uma mesa dissolve na outra. */
  minutes: Minutes;
  /** Endereço da pasta que tem `scenes/`, terminado em barra. */
  assets?: string;
  className?: string;
}

/**
 * A mesa de marcar parada, para o painel. A altura vem de `className`. O peso cabe com a sombra inteira em qualquer hora se
 * a faixa tiver 140 px de altura no celular ou um quinto da largura no computador.
 */
export function StillLight({ minutes, assets = "/", className = "" }: StillLightProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [still, setStill] = useState<Still | null>(null);

  useEffect(() => {
    const pictures = matchMedia(PICTURES);
    let current: Still | null = null;
    let gone = false;
    const update = async () => {
      if (!pictures.matches || current) return;
      const { drawStill } = await import("./still");
      if (gone || current || !canvas.current) return;
      current = drawStill(canvas.current, assets);
      setStill(current);
    };
    const start = () => void update();
    start();
    pictures.addEventListener("change", start);
    return () => {
      gone = true;
      pictures.removeEventListener("change", start);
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
