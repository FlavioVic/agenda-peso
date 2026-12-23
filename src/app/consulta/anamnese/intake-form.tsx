"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { PatientShell } from "@/components/patient-shell";
import { useSubmit } from "@/components/use-submit";
import { text } from "@/domain/intake/answers";
import { EXAMPLE_ANSWERS } from "@/domain/intake/example";
import { SCREENS, STEPS } from "@/domain/intake/questions";
import type { Answers, AnswerValue } from "@/domain/intake/types";
import { ageFrom, fieldError, isVisible } from "@/domain/intake/validation";
import { todayAsDate } from "@/domain/scheduling/time";
import { sendIntake } from "../actions";
import { ConsentText } from "./consent-text";
import { clearDraft, loadDraft, saveDraft } from "./draft";
import { FieldInput } from "./field-input";
import styles from "./intake.module.css";
import { Orchard } from "./orchard";

const CONSENT = -1;
const REVIEW = SCREENS.length;

interface Props {
  appointmentId: string;
  patientName: string;
  showExample: boolean;
}

export function IntakeForm({ appointmentId, patientName, showExample }: Props) {
  const [answers, setAnswers] = useState<Answers>({ name: patientName });
  const [consent, setConsent] = useState(false);
  const [position, setPosition] = useState(CONSENT);
  /** Veio da revisão para corrigir uma etapa; ao terminar, volta para lá. */
  const [editing, setEditing] = useState(false);
  const [goingBack, setGoingBack] = useState(false);
  /** Perguntas que já estavam visíveis quando a tela abriu; as outras entram com animação própria. */
  const [initialFields, setInitialFields] = useState<string[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const { pending, failure, submit: send } = useSubmit();
  const router = useRouter();
  const layout = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const draft = loadDraft(appointmentId);
    // O rascunho só existe no navegador: lê-lo na primeira renderização quebraria a hidratação.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (draft) setAnswers(draft);
  }, [appointmentId]);

  useEffect(() => {
    if (position === CONSENT) return;
    // Leva ao início do formulário, e não da página: no celular o cabeçalho sai de cena.
    layout.current?.scrollIntoView();
    heading.current?.focus({ preventScroll: true });
  }, [position]);

  function update(id: string, value: AnswerValue | undefined) {
    const next = { ...answers, [id]: value };
    setAnswers(next);
    saveDraft(appointmentId, next);
    if (errors[id]) setErrors({ ...errors, [id]: "" });
  }

  function goTo(next: number) {
    setMessage("");
    setGoingBack(next < position);
    setInitialFields((SCREENS[next]?.fields ?? []).filter((field) => isVisible(field, answers)).map((field) => field.id));
    setPosition(next);
  }

  const screen = SCREENS[position];
  const leavesStep = (next: number) => SCREENS[next]?.stepIndex !== screen?.stepIndex;

  function advance(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (position === CONSENT) {
      if (consent) goTo(0);
      else setMessage("Marque esta opção para continuar.");
      return;
    }
    if (!screen) return submit();
    const today = todayAsDate();
    const found = Object.fromEntries(screen.fields.map((field) => [field.id, fieldError(field, answers, today) ?? ""]));
    setErrors(found);
    const invalid = screen.fields.find((field) => found[field.id]);
    if (invalid) {
      event.currentTarget.querySelector<HTMLElement>(`[data-field="${invalid.id}"] :is(input, textarea)`)?.focus();
      return;
    }
    move(1);
  }

  function move(step: 1 | -1) {
    if (editing && leavesStep(position + step)) {
      setEditing(false);
      goTo(REVIEW);
    } else goTo(position + step);
  }

  function submit() {
    send(async () => {
      const problem = await sendIntake({ answers, consent });
      if (!problem) {
        clearDraft(appointmentId);
        router.push("/consulta?aviso=anamnese");
        return;
      }
      if (problem.fieldId) {
        setEditing(true);
        goTo(SCREENS.findIndex((item) => item.fields.some((field) => field.id === problem.fieldId)));
      }
      setMessage(problem.message);
    });
  }

  if (position === CONSENT) {
    return (
      <PatientShell
        title="Conte como você come e vive"
        lead={`São ${STEPS.length} etapas curtas para preparar a sua consulta. Quase tudo é opcional: pule o que quiser.`}
        fruit="jambo"
      >
        <form className="stack" onSubmit={advance} noValidate>
          <h2>Antes, o seu consentimento</h2>
          <p className="muted">Rascunho para revisão jurídica. Os espaços tracejados serão preenchidos antes do uso real.</p>
          <ConsentText />
          <label className={`check ${styles.consent}`}>
            <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} />
            <span>
              <b>Concordo com o uso dos meus dados de saúde</b> para o meu atendimento nutricional, como descrito acima.
            </span>
          </label>
          <p className="error" role="alert">
            {message}
          </p>
          <div className={styles.actions}>
            <Link className="button" href="/consulta">
              Voltar
            </Link>
            <button className={`primary ${styles.next}`}>Concordo e quero começar</button>
          </div>
        </form>
      </PatientShell>
    );
  }

  const stepIndex = screen?.stepIndex ?? STEPS.length;
  const percent = Math.round((position / REVIEW) * 100);
  const isMinor = ageFrom(text(answers, "birthDate"), todayAsDate()) < 18;
  return (
    <div ref={layout} className={styles.layout}>
      <Orchard stepIndex={stepIndex} />
      <div>
        <div
          className={styles.progress}
          role="progressbar"
          aria-label="Progresso"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
        >
          <i style={{ transform: `scaleX(${percent / 100})` }} />
        </div>
        <form className={styles.form} onSubmit={advance} noValidate>
          <div key={position} className={`${styles.screen} ${goingBack ? styles.back : ""}`}>
            <h2 ref={heading} tabIndex={-1}>
              {screen?.title ?? "Pronto! Quer conferir algo?"}
            </h2>
            {screen?.intro && <p>{screen.intro}</p>}
            {(failure || message) && (
              <p className="error" role="alert">
                {failure || message}
              </p>
            )}
            {screen?.fields
              .filter((field) => isVisible(field, answers))
              .map((field) => (
                <FieldInput
                  key={field.id}
                  field={field}
                  answers={answers}
                  error={errors[field.id]}
                  revealed={!initialFields.includes(field.id)}
                  onChange={(value) => update(field.id, value)}
                />
              ))}
            {isMinor && screen?.fields.some((field) => field.id === "birthDate") && (
              <p className="notice">
                Pessoas com menos de 18 anos precisam da autorização de um responsável. Fale com o consultório antes de seguir.
              </p>
            )}
            {position === 0 && showExample && (
              <p className={styles.field}>
                <button
                  type="button"
                  onClick={() => {
                    const example = { ...EXAMPLE_ANSWERS, name: patientName };
                    setAnswers(example);
                    saveDraft(appointmentId, example);
                    goTo(REVIEW);
                  }}
                >
                  Preencher com respostas fictícias
                </button>
              </p>
            )}
            {!screen && (
              <>
                <p>Ao enviar, suas respostas vão para o nutricionista. Depois disso, mudanças só na consulta.</p>
                <ul className={styles.review}>
                  {STEPS.map((step, index) => (
                    <li key={step.title}>
                      <span>{step.title}</span>
                      <button
                        type="button"
                        className="quiet"
                        aria-label={`Editar ${step.title}`}
                        onClick={() => {
                          setEditing(true);
                          goTo(SCREENS.findIndex((item) => item.stepIndex === index));
                        }}
                      >
                        Editar
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
          <div className={styles.actions}>
            <button type="button" disabled={pending} onClick={() => move(-1)}>
              Voltar
            </button>
            <button className={`primary ${styles.next}`} disabled={pending}>
              {screen ? (editing && leavesStep(position + 1) ? "Salvar e voltar" : "Continuar") : pending ? "Enviando…" : "Enviar anamnese"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
