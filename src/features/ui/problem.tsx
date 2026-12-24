import styles from "./problem.module.css";
import { tie } from "./tie";

/** O que houve e o que fazer, em uma linha, na cor do problema. Ligue ao controle com `aria-describedby`. */
export function Problem({ id, children }: { id: string; children: string | null | undefined }) {
  return children ? (
    <p id={id} className={styles.problem}>
      {tie(children)}
    </p>
  ) : null;
}

/** Depois de uma tentativa que não passou: leva o foco ao primeiro controle com problema. */
export function focusFirstProblem(root: ParentNode = document) {
  const wrong = [...root.querySelectorAll<HTMLElement>('[aria-invalid="true"]:enabled')];
  // Durante a troca de tela, o texto que sai ainda está na página.
  const first = wrong.find((control) => !control.closest("[inert]"));
  const chosen =
    first?.querySelector<HTMLElement>("input:enabled:checked") ?? first?.querySelector<HTMLElement>("input:enabled");
  (chosen ?? first)?.focus();
}
