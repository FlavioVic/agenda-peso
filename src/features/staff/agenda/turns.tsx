import type { Day } from "@/application/contracts";
import { agenda as words } from "@/content/agenda";
import { BackIcon } from "@/design";
import { addDays } from "@/domain/scheduling/time";
import { Button } from "@/features/ui";
import styles from "./week-screen.module.css";

interface TurnsProps {
  monday: Day;
  /** A segunda-feira desta semana. */
  current: Day;
  onTurn: (monday: Day) => void;
}

/** Semana anterior, próxima e a volta para esta. */
export function Turns({ monday, current, onTurn }: TurnsProps) {
  return (
    <div className={styles.turns}>
      {monday !== current && (
        <Button look="text" onClick={() => onTurn(current)}>
          {words.current}
        </Button>
      )}
      <button
        type="button"
        className={styles.turn}
        aria-label={words.previous}
        onClick={() => onTurn(addDays(monday, -7))}
      >
        <BackIcon />
      </button>
      <button type="button" className={styles.turn} aria-label={words.next} onClick={() => onTurn(addDays(monday, 7))}>
        <BackIcon className={styles.forward ?? ""} />
      </button>
    </div>
  );
}
