import styles from "./intake.module.css";

/** Ainda sem revisão jurídica (veja o README). Ao mudar o texto, mude também CONSENT_VERSION em server/intakes.ts. */
export const ConsentText = () => (
  <div className={styles.terms}>
    <p>
      <b>O que guardamos.</b> Suas respostas sobre saúde, rotina e alimentação.
    </p>
    <p>
      <b>Para quê.</b> Só para o seu atendimento. Não vendemos nem usamos em publicidade.
    </p>
    <p>
      <b>Quem lê.</b> Só o nutricionista que atende você.
    </p>
    <p>
      <b>Por quanto tempo.</b> Pelo prazo que as normas da profissão exigem para o prontuário.
    </p>
    <p>
      <b>Seus direitos.</b> Você pode ver, corrigir ou pedir para apagar seus dados, nos limites da lei, e retirar este consentimento. Fale
      com o consultório. Sem as respostas, o atendimento pode ficar limitado.
    </p>
  </div>
);
