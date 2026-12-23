import Image, { type StaticImageData } from "next/image";
import { useState } from "react";
import caderno from "@/images/caderno.webp";
import cama from "@/images/cama.webp";
import cereal from "@/images/cereal.webp";
import copo from "@/images/copo.webp";
import corrida from "@/images/corrida.webp";
import cozinha from "@/images/cozinha.webp";
import frutas from "@/images/frutas.webp";
import gravida from "@/images/gravida.webp";
import jantar from "@/images/jantar.webp";
import lentilha from "@/images/lentilha.webp";
import mesa from "@/images/mesa.webp";
import pao from "@/images/pao.webp";
import prato from "@/images/prato.webp";
import remedio from "@/images/remedio.webp";
import trena from "@/images/trena.webp";
import trilha from "@/images/trilha.webp";
import styles from "./scene.module.css";

/** Onde a foto fica na tela. O título, as opções e o botão não mudam de lugar. */
type Frame = "full" | "tall" | "window" | "corner" | "column" | "strip";

interface SceneData {
  photo: StaticImageData;
  frame: Frame;
  focus?: string;
}

/** A foto de cada tela, pelo id da primeira pergunta. */
const SCENES: Record<string, SceneData> = {
  cover: { photo: prato, frame: "full" },
  birthDate: { photo: cozinha, frame: "tall", focus: "20% 40%" },
  goals: { photo: trilha, frame: "full", focus: "58% 40%" },
  obstacles: { photo: pao, frame: "window" },
  weight: { photo: trena, frame: "column" },
  conditions: { photo: copo, frame: "strip" },
  pregnancy: { photo: gravida, frame: "tall", focus: "70% 50%" },
  takesMedication: { photo: remedio, frame: "corner" },
  allergy: { photo: cereal, frame: "window" },
  eatingPattern: { photo: frutas, frame: "column" },
  bowel: { photo: lentilha, frame: "corner" },
  sleep: { photo: cama, frame: "full" },
  exercises: { photo: corrida, frame: "full" },
  morning: { photo: mesa, frame: "strip" },
  message: { photo: caderno, frame: "window", focus: "60% 30%" },
  review: { photo: jantar, frame: "full" },
};

const DEFAULT = SCENES.cover!;
export const frameOf = (id: string) => (SCENES[id] ?? DEFAULT).frame;

/**
 * Fotos do formulário. A nova abre como cortina enquanto a anterior some,
 * e a próxima já fica carregada. São decoração, por isso ficam fora da leitura de tela.
 */
export function Scene({ id, next }: { id: string; next: string }) {
  const [shown, setShown] = useState({ current: id, previous: "" });
  if (shown.current !== id) setShown({ current: id, previous: shown.current });
  return (
    <div className={styles.scene} aria-hidden="true">
      {[...new Set([id, shown.previous, next])].filter(Boolean).map((name) => {
        const { photo, frame, focus } = SCENES[name] ?? DEFAULT;
        const state = name === id ? styles.current : name === shown.previous ? styles.leaving : styles.waiting;
        return (
          <div key={name} className={`${styles.frame} ${styles[frame]} ${state}`}>
            <Image
              src={photo}
              alt=""
              fill
              sizes={frame === "full" ? "100vw" : "(max-width: 899px) 100vw, 46vw"}
              placeholder="blur"
              loading="eager"
              style={{ objectPosition: focus }}
            />
          </div>
        );
      })}
    </div>
  );
}
