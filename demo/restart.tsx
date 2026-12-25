import { useState } from "react";
import { settings } from "@/content/settings";
import { system } from "@/content/system";
import { paths, useNavigation } from "@/features/shell";
import { forgetNotes } from "@/features/staff/shell/own-device";
import { Confirm } from "@/features/ui";
import { practice } from "./gateways";
import styles from "./restart.module.css";

const { restart: text } = settings;

/** Fica no pé de Ajustes. Só existe aqui, onde os dados moram no navegador de quem olha. */
export function Restart() {
  const { replace } = useNavigation();
  const [isWaiting, setWaiting] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const restart = async () => {
    setWaiting(true);
    setProblem(null);
    try {
      forgetNotes();
      await practice.restart();
      // Ajustes ficaria com o que leu ao abrir. Em Hoje, a pessoa vê que recomeçou.
      return replace(paths.today);
    } catch {
      setProblem(system.unexpected);
    }
    setWaiting(false);
  };

  return (
    <div className={styles.place}>
      <Confirm
        {...text}
        waiting={isWaiting ? system.working : null}
        problem={problem}
        onConfirm={() => void restart()}
      />
    </div>
  );
}
