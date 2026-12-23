"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, type MouseEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { PatientShell } from "@/components/patient-shell";
import { useSubmit } from "@/components/use-submit";
import { text } from "@/domain/intake/answers";
import { EXAMPLE_ANSWERS } from "@/domain/intake/example";
import { STEPS } from "@/domain/intake/questions";
import { canSkip, isSettledByChoice, neighborScreen, resumeScreen, SCREENS, visibleFields } from "@/domain/intake/screens";
import type { Answers, AnswerValue } from "@/domain/intake/types";
import { ageFrom, fieldError } from "@/domain/intake/validation";
import { todayAsDate } from "@/domain/scheduling/time";
import { sendIntake } from "../actions";
import { ConsentText } from "./consent-text";
import { clearDraft, loadDraft, saveDraft } from "./draft";
import { FieldInput } from "./field-input";
import styles from "./intake.module.css";
import { Orchard } from "./orchard";

const CONSENT = -1;
const REVIEW = SCREENS.length;
/** Um clique até este tempo depois do toque veio do dedo ou do mouse, não do teclado. */
const TAP_MS = 900;
/** Tempo para a pessoa ver a opção marcada antes de a tela mudar. */
const SHOW_CHOICE_MS = 300;

interface Props {
  appointmentId: string;
  patientName: string;
  showExample: boolean;
  /** Confirmação da consulta, para quem acabou de marcar. */
  confirmation: ReactNode;
}

export function IntakeForm({ appointmentId, patientName, showExample, confirmation }: Props) {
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
  /** Uma resposta foi tocada e já dá para avançar, se ela não abriu outra pergunta. */
  const [tapped, setTapped] = useState(false);
  const autoAdvance = useRef<number>(undefined);
  const lastPointer = useRef(Number.NEGATIVE_INFINITY);
  const form = useRef<HTMLFormElement>(null);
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

  useEffect(() => () => window.clearTimeout(autoAdvance.current), [position]);

  useEffect(() => {
    if (!tapped) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTapped(false);
    const current = SCREENS[position];
    if (current && isSettledByChoice(current, answers)) form.current?.requestSubmit();
  }, [tapped, position, answers]);

  function update(id: string, value: AnswerValue | undefined) {
    const next = { ...answers, [id]: value };
    setAnswers(next);
    saveDraft(appointmentId, next);
    if (errors[id]) setErrors({ ...errors, [id]: "" });
  }

  function goTo(next: number) {
    const target = SCREENS[next];
    setMessage("");
    setGoingBack(next < position);
    setInitialFields(target ? visibleFields(target, answers).map((field) => field.id) : []);
    setPosition(next);
  }

  /** Toque ou clique em uma resposta única já avança. Pelo teclado, só o botão: as setas passam por todas as opções. */
  function advanceOnTap(event: MouseEvent<HTMLElement>) {
    const isChoice = event.target instanceof HTMLInputElement && event.target.type === "radio";
    if (!isChoice || event.timeStamp - lastPointer.current > TAP_MS) return;
    window.clearTimeout(autoAdvance.current);
    autoAdvance.current = window.setTimeout(() => setTapped(true), SHOW_CHOICE_MS);
  }

  const screen = SCREENS[position];
  const nextPosition = neighborScreen(position, 1, answers);
  const previousPosition = neighborScreen(position, -1, answers);
  const leavesStep = (next: number) => SCREENS[next]?.stepIndex !== screen?.stepIndex;
  const saving = editing && leavesStep(nextPosition);
  const skipping = !!screen && !saving && canSkip(screen, answers);
  const buttonLabel = !screen ? (pending ? "Enviando…" : "Enviar anamnese") : saving ? "Salvar e voltar" : skipping ? "Pular" : "Continuar";

  function advance(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (position === CONSENT) {
      if (consent) goTo(resumeScreen(answers));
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
    move(nextPosition);
  }

  function move(next: number) {
    if (editing && leavesStep(next)) {
      setEditing(false);
      goTo(REVIEW);
    } else goTo(next);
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
        title={confirmation ? "Consulta confirmada" : "Conte como você come e vive"}
        lead={`${confirmation ? "Falta só contar como você come e vive. " : ""}São ${STEPS.length} etapas curtas, uma pergunta por vez, para preparar a sua consulta. Quase tudo é opcional: pule o que quiser.`}
        fruit="jambo"
        aside={confirmation}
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
              Depois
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
        <form
          ref={form}
          className={styles.form}
          onSubmit={advance}
          onPointerDown={(event) => {
            lastPointer.current = event.timeStamp;
          }}
          onKeyDown={() => {
            lastPointer.current = Number.NEGATIVE_INFINITY;
          }}
          onClick={advanceOnTap}
          noValidate
        >
          <div key={position} className={`${styles.screen} ${goingBack ? styles.back : ""}`}>
            <h2 ref={heading} tabIndex={-1}>
              {screen?.title ?? "Pronto! Quer conferir algo?"}
            </h2>
            {screen?.hint && screen.titleIsQuestion && <p className="muted">{screen.hint}</p>}
            {(failure || message) && (
              <p className="error" role="alert">
                {failure || message}
              </p>
            )}
            {screen &&
              visibleFields(screen, answers).map((field, index) => (
                <FieldInput
                  key={field.id}
                  field={field}
                  answers={answers}
                  error={errors[field.id]}
                  labelHidden={index === 0 && screen.titleIsQuestion}
                  mealId={screen.mealId}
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
            <button type="button" disabled={pending} onClick={() => move(previousPosition)}>
              Voltar
            </button>
            <button className={`${skipping ? "" : "primary"} ${styles.next}`} disabled={pending}>
              {buttonLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
