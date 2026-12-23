"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, type MouseEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { Unmask } from "@/components/unmask";
import { useSubmit } from "@/components/use-submit";
import { text } from "@/domain/intake/answers";
import { STEPS } from "@/domain/intake/questions";
import { canSkip, isSettledByChoice, neighborScreen, progress, resumeScreen, SCREENS, visibleFields } from "@/domain/intake/screens";
import type { Answers, AnswerValue } from "@/domain/intake/types";
import { ageFrom, fieldError } from "@/domain/intake/validation";
import { todayAsDate } from "@/domain/scheduling/time";
import { sendIntake } from "../actions";
import { ConsentText } from "./consent-text";
import { clearDraft, loadDraft, saveDraft } from "./draft";
import { FieldInput } from "./field-input";
import styles from "./intake.module.css";
import { frameOf, Scene } from "./scene";

const COVER = -2;
const CONSENT = -1;
const REVIEW = SCREENS.length;
/** Um clique até este tempo depois do toque veio do dedo ou do mouse, não do teclado. */
const TAP_MS = 900;
/** Tempo para a pessoa ver a opção marcada antes de a tela mudar. */
const SHOW_CHOICE_MS = 300;

const sceneOf = (position: number) => (position < 0 ? "cover" : (SCREENS[position]?.fields[0]!.id ?? "review"));

interface Props {
  appointmentId: string;
  /** Confirmação da consulta, para quem acabou de marcar. */
  confirmation: ReactNode;
}

export function IntakeForm({ appointmentId, confirmation }: Props) {
  const [answers, setAnswers] = useState<Answers>({});
  const [consent, setConsent] = useState(false);
  const [position, setPosition] = useState(COVER);
  /** Veio da revisão para corrigir uma etapa; ao terminar, volta para lá. */
  const [editing, setEditing] = useState(false);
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
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const draft = loadDraft(appointmentId);
    // O rascunho só existe no navegador: lê-lo na primeira renderização quebraria a hidratação.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (draft) setAnswers(draft);
  }, [appointmentId]);

  useEffect(() => {
    if (position === COVER) return;
    window.scrollTo(0, 0);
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
  const previousPosition = position === CONSENT ? COVER : neighborScreen(position, -1, answers);
  const leavesStep = (next: number) => SCREENS[next]?.stepIndex !== screen?.stepIndex;
  const saving = editing && leavesStep(nextPosition);
  const skipping = !!screen && !saving && canSkip(screen, answers);
  const buttonLabel = () => {
    if (position === CONSENT) return "Concordo";
    if (!screen) return pending ? "Enviando…" : "Enviar anamnese";
    if (saving) return "Salvar e voltar";
    return skipping ? "Pular" : "Continuar";
  };

  function advance(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (position === CONSENT) {
      setConsent(true);
      return goTo(resumeScreen(answers));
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

  const scene = sceneOf(position);
  const nextScene = sceneOf(position < 0 ? position + 1 : nextPosition);
  const page = `${styles.page} ${styles[frameOf(scene)]}`;

  if (position === COVER) {
    return (
      <>
        <Scene id={scene} next="birthDate" />
        <div className={`${page} ${styles.cover}`}>
          <div className="stack">
            <h1>
              <Unmask>{confirmation ? "Consulta confirmada" : "Antes da consulta"}</Unmask>
            </h1>
            {confirmation}
            <p className="lead">
              {confirmation && "Agora, a sua anamnese. "}
              {SCREENS.length} perguntas curtas. Pule o que quiser.
            </p>
            <div className="row enter">
              <button className="primary" onClick={() => goTo(CONSENT)}>
                Começar
              </button>
              <Link className="button quiet" href="/consulta">
                Responder depois
              </Link>
            </div>
          </div>
        </div>
      </>
    );
  }

  const { current, total } = progress(position, answers);
  const isMinor = ageFrom(text(answers, "birthDate"), todayAsDate()) < 18;
  const title = position === CONSENT ? "Podemos usar suas respostas?" : (screen?.title ?? "Tudo pronto");
  return (
    <>
      <Scene id={scene} next={nextScene} />
      <div className={page}>
        <div className={styles.top}>
          <button type="button" className="quiet" disabled={pending} onClick={() => move(previousPosition)}>
            Voltar
          </button>
          <div
            className={styles.progress}
            role="progressbar"
            aria-label="Progresso"
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={current}
          >
            <i style={{ transform: `scaleX(${current / total})` }} />
          </div>
          {screen && (
            <small className={styles.count}>
              {current} de {total}
            </small>
          )}
        </div>
        <form
          ref={form}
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
          <div key={position} className={styles.screen}>
            <h1 className={styles.title} ref={heading} tabIndex={-1}>
              <Unmask>{title}</Unmask>
            </h1>
            {screen?.hint && <p className="muted">{screen.hint}</p>}
            {position === CONSENT && (
              <>
                <p>Só o nutricionista da sua consulta lê, e só para o seu atendimento.</p>
                <details className={styles.terms}>
                  <summary>Ler o termo completo</summary>
                  <ConsentText />
                </details>
              </>
            )}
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
                  revealed={!initialFields.includes(field.id)}
                  onChange={(value) => update(field.id, value)}
                />
              ))}
            {isMinor && screen?.fields.some((field) => field.id === "birthDate") && (
              <p className="notice">
                Pessoas com menos de 18 anos precisam da autorização de um responsável. Fale com o consultório antes de seguir.
              </p>
            )}
            {position === REVIEW && (
              <>
                <p className="muted">Ao enviar, só o nutricionista lê. Depois disso, mudanças só na consulta.</p>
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
            <button className={skipping ? styles.skip : "primary"} disabled={pending}>
              {buttonLabel()}
            </button>
          </div>
        </form>
      </div>
    </>
  );
}
