"use client";

import { useEffect, useId, useRef } from "react";
import type { StaffAppointment } from "@/application/contracts";
import { system } from "@/content/system";
import { visit as words } from "@/content/visit";
import { AGREEMENT_LIMIT, agreementItems } from "@/domain/patient/agreement";
import { makesSense } from "@/domain/notices/queue";
import { useNow } from "@/features/shell";
import { SendMessage } from "@/features/staff/shell";
import { Button, LongField, Unfold } from "@/features/ui";
import styles from "./agreement.module.css";
import type { AgreementState } from "./use-agreement";

const { agreement: text } = words;

interface AgreementProps extends AgreementState {
  appointment: StaffAppointment;
  onSent: () => void;
}

/**
 * O que a pessoa leva para casa. Tem botão de salvar, e a anotação não tem, porque aqui há um leitor do outro lado: frase
 * pela metade não pode aparecer no celular do paciente.
 */
export function Agreement({ appointment, onSent, ...state }: AgreementProps) {
  const { saved, draft, isOpen, isWorking, isRecovered, news, problem, toggle, write, save } = state;
  const now = useNow();
  const id = useId();
  const form = useRef<HTMLFormElement>(null);
  const items = agreementItems(saved);
  const hasItems = items.length > 0;
  const isUnchanged = draft.trim() === saved;

  useEffect(() => {
    // O que voltou do aparelho abriu sozinho: ninguém pediu para escrever agora.
    if (isOpen && !isRecovered) form.current?.querySelector("textarea")?.focus({ preventScroll: true });
  }, [isOpen, isRecovered]);

  return (
    <section className={styles.agreement} aria-label={text.title}>
      {hasItems && !isOpen && (
        <>
          <h2 className={styles.title}>{text.title}</h2>
          <ul className={styles.items}>
            {items.map((item, index) => (
              <li key={index}>{item}</li>
            ))}
          </ul>
        </>
      )}
      <div className={styles.row}>
        {hasItems && !isOpen && makesSense("agreed", appointment, now) && (
          <SendMessage appointmentId={appointment.id} kind="agreed" onSent={onSent} />
        )}
        <Button look={hasItems ? "text" : "quiet"} aria-expanded={isOpen} aria-controls={id} onClick={toggle}>
          {isOpen ? text.close : hasItems ? text.change : text.write}
        </Button>
      </div>
      <Unfold id={id} isOpen={isOpen}>
        <form
          ref={form}
          className={styles.form}
          onSubmit={(event) => {
            event.preventDefault();
            if (!isUnchanged && draft.length <= AGREEMENT_LIMIT) void save();
          }}
        >
          <LongField
            label={text.label}
            hint={text.hint}
            example={text.example}
            lines={3}
            limit={AGREEMENT_LIMIT}
            lettersLeft={text.left}
            value={draft}
            onChange={write}
          />
          {isRecovered && <p className={styles.soft}>{text.recovered}</p>}
          <Button
            type="submit"
            look="quiet"
            disabled={isUnchanged || draft.length > AGREEMENT_LIMIT}
            waiting={isWorking ? system.working : null}
          >
            {text.save}
          </Button>
        </form>
      </Unfold>
      <p role="status" className={problem ? styles.problem : styles.soft}>
        {problem ?? news}
      </p>
    </section>
  );
}
