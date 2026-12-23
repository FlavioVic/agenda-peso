import styles from "./intake.module.css";

const Blank = ({ children }: { children: string }) => <span className={styles.blank}>{children}</span>;

/** Rascunho. Ao mudar o texto, mude também CONSENT_VERSION em server/intakes.ts. */
export function ConsentText() {
  return (
    <div className={styles.terms}>
      <p>
        <b>Quem cuida dos dados.</b> O nutricionista: <Blank>nome completo, CRN e contato</Blank>.
      </p>
      <p>
        <b>O que é coletado.</b> Suas respostas sobre identificação, saúde, rotina, alimentação e medidas. Dados de saúde são sensíveis e
        têm proteção especial na lei.
      </p>
      <p>
        <b>Para quê.</b> Só para preparar e acompanhar seu atendimento nutricional. Não serão vendidos nem usados em publicidade.
      </p>
      <p>
        <b>Quem lê.</b> Só o nutricionista que atende você.
      </p>
      <p>
        <b>Por quanto tempo.</b> O prontuário tem prazo mínimo de guarda definido pelas normas da profissão:{" "}
        <Blank>prazo a confirmar</Blank>.
      </p>
      <p>
        <b>Seus direitos.</b> Você pode ver, corrigir e pedir a exclusão dos dados, nos limites da lei, e retirar este consentimento quando
        quiser em <Blank>canal de contato</Blank>. Recusar não gera punição, mas sem as informações o atendimento pode não ser possível.
      </p>
    </div>
  );
}
