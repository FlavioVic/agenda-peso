import { useId, type ReactNode } from "react";
import styles from "./section.module.css";

interface SectionProps {
  title: string;
  /** Um botão pequeno na linha do título: "Anotar medidas". */
  action?: ReactNode;
  children: ReactNode;
}

/** Um assunto dentro da tela. Separa por espaço, nunca por caixa. */
export function Section({ title, action, children }: SectionProps) {
  const id = useId();
  return (
    <section aria-labelledby={id} className={styles.section}>
      <div className={styles.head}>
        <h2 id={id} className={styles.title}>
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

interface FactsProps {
  facts: readonly { label: string; value: ReactNode; isAlert?: boolean }[];
}

/** Pergunta e resposta lado a lado, para ler de relance: a resposta é que tem peso. */
export function Facts({ facts }: FactsProps) {
  return (
    <dl className={styles.facts}>
      {facts.map(({ label, value, isAlert }) => (
        <div key={label} className={styles.fact}>
          <dt className={styles.label}>{label}</dt>
          <dd className={isAlert ? styles.alert : styles.value}>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
