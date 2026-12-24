import { Button, Notice } from "@/features/ui";
import styles from "./file-problem.module.css";
import type { save } from "./files";

export type FileProblem = Exclude<Awaited<ReturnType<typeof save>>, "saved">;

export const problemText: Record<FileProblem, string> = {
  unsure: "Se nada baixou, este navegador não deixa baixar daqui.",
  missing: "Este arquivo não existe.",
  failed: "O arquivo não baixou. Tente de novo.",
};

/** O arquivo não veio, e a tela continua como estava: o recado fica no alto até a pessoa dispensar. */
export function FileProblemNotice({ problem, onClose }: { problem: FileProblem | null; onClose: () => void }) {
  return (
    <div role="status" className={styles.place}>
      {problem && (
        <Notice
          tone="alert"
          action={
            <Button look="text" onClick={onClose}>
              Fechar
            </Button>
          }
        >
          {problemText[problem]}
        </Notice>
      )}
    </div>
  );
}
