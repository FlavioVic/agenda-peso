import type { CSSProperties } from "react";
import { Fruit, type FruitName } from "@/components/fruit";
import { STEPS } from "@/domain/intake/questions";
import styles from "./intake.module.css";

const ORDER: { name: FruitName; crop: string }[] = [
  { name: "jambo", crop: "-34%" },
  { name: "mamao", crop: "-50%" },
  { name: "cacau", crop: "-12%" },
];

/** Enquadramentos: a cada etapa a fruta muda de posição, então o pomar anda junto com a pessoa. */
const FRAMES = [
  ["0%", "0%", "0deg"],
  ["-5%", "-4%", "4deg"],
  ["4%", "2%", "-5deg"],
  ["-8%", "-3%", "2deg"],
] as const;

/** Lateral ilustrada da anamnese, com a etapa atual. `stepIndex` igual ao total é a revisão. */
export function Orchard({ stepIndex }: { stepIndex: number }) {
  const [x, y, turn] = FRAMES[stepIndex % FRAMES.length]!;
  const step = STEPS[stepIndex];
  return (
    <div className={styles.side} style={{ "--drift-x": x, "--drift-y": y, "--turn": turn } as CSSProperties}>
      {ORDER.map(({ name, crop }, index) => (
        <span key={name} style={{ "--crop": crop } as CSSProperties}>
          <Fruit name={name} priority active={index === stepIndex % ORDER.length} />
        </span>
      ))}
      <div className={styles.label}>
        <b>{step?.title ?? "Tudo respondido"}</b>
        {step && `, ${stepIndex + 1} de ${STEPS.length}`}
        <ol className={styles.steps}>
          {STEPS.map((item, index) => (
            <li key={item.title} aria-current={index === stepIndex ? "step" : undefined} data-done={index < stepIndex || undefined}>
              {item.title}
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
