import { clock } from "@/content/format";
import { overlaps } from "@/domain/scheduling/periods";
import type { Period } from "@/domain/scheduling/types";
import { classes } from "@/features/ui/classes";
import styles from "./cell.module.css";
import { placeOf } from "./cell";
import type { Sketch } from "./sketch";

/** A peça que ainda não existe, no lugar e no tamanho certos. Só se vê: quem ouve tem a mesma coisa no formulário. */
export function SketchView({ sketch, range }: { sketch: Sketch; range: Period }) {
  const shown = { start: Math.max(sketch.start, range.start), end: Math.min(sketch.end, range.end) };
  if (!overlaps(sketch, range)) return null;
  const isVisit = sketch.type === "visit";
  return (
    <li
      className={classes(
        styles.cell,
        styles.sketch,
        !isVisit && styles.block,
        isVisit && sketch.collides && styles.collides,
      )}
      style={placeOf(shown, range.start)}
      aria-hidden="true"
    >
      {isVisit && (
        <span className={styles.face}>
          <span className={styles.line}>
            <span className={styles.hour}>{clock(sketch.start)}</span>
            <span className={styles.name}>{sketch.name}</span>
          </span>
        </span>
      )}
    </li>
  );
}
