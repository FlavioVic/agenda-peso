import type { Minutes } from "@/application/contracts";
import { agenda } from "@/content/agenda";
import type { FitIn } from "@/domain/scheduling/fit-in";
import styles from "./panel.module.css";

const words = agenda.fitIn;

interface WarningsProps {
  check: FitIn | null;
  bufferMinutes: Minutes;
  problem: string | null;
}

/** O que a hora escolhida atravessa. Fora do expediente ou sobre bloqueio só avisa; em cima de alguém, não entra. */
export function Warnings({ check, bufferMinutes, problem }: WarningsProps) {
  const wrong = problem ?? (check?.collides ? words.collides : null);
  const crossed = check?.crosses.map((crossing) =>
    crossing === "buffer" ? words.crosses.buffer(bufferMinutes) : words.crosses[crossing],
  );
  return (
    <div role="status">
      {wrong ? (
        <p className={styles.problem}>{wrong}</p>
      ) : (
        crossed?.map((warning) => (
          <p key={warning} className={styles.warning}>
            {warning}
          </p>
        ))
      )}
    </div>
  );
}
