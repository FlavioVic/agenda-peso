"use client";

import { useEffect, useEffectEvent, useLayoutEffect, useRef, type ReactNode } from "react";
import { intake, intakeFields, intakeOptions, medicationHint, suspectedFoodsLabel } from "@/content/intake";
import { system } from "@/content/system";
import { type ChoiceId, type Field, type FieldId, FIELDS } from "@/domain/intake/fields";
import { TIME } from "@/design/tokens";
import type { Question } from "@/domain/intake/questions";
import { toggleOption } from "@/domain/intake/screens";
import type { AnswerValue, IntakeContext } from "@/domain/intake/types";
import type { Problem } from "@/domain/intake/validation";
import { ChooseMany, ChooseOne, DateField, LongField, NumberField, partsOf, TextField, Unfold } from "@/features/ui";
import { Conditions } from "./conditions";
import { Flow } from "./flow-of-words";
import styles from "./intake.module.css";
import { type Typed, writeDate } from "./typed";

export interface QuestionFieldsProps {
  /** Todas as da tela, na ordem. As que não valem agora ficam dobradas, e o que estava escrito volta se voltarem. */
  questions: Question[];
  visible: Question[];
  typed: Typed;
  problems: Problem[];
  context: IntakeContext;
  onAnswer: (id: FieldId, value: AnswerValue) => void;
  /** Uma pergunta abriu fora da vista, ou acabou de ser vista. */
  onBelow: (isBelow: boolean) => void;
}

/** As perguntas de uma tela, uma embaixo da outra. A primeira é o próprio título. */
export function QuestionFields({ questions, visible, onBelow, ...props }: QuestionFieldsProps) {
  return (
    <div className={styles.questions}>
      {questions.map((question, index) => {
        const field = <QuestionField {...props} id={question.id} isTitle={index === 0 && question.id !== "weight"} />;
        const after = index > 0 ? styles.after : undefined;
        return question.when ? (
          <Follow key={question.id} className={after} isOpen={visible.includes(question)} onBelow={onBelow}>
            {field}
          </Follow>
        ) : (
          <div key={question.id} className={after}>
            {field}
          </div>
        );
      })}
    </div>
  );
}

interface FollowProps {
  isOpen: boolean;
  className: string | undefined;
  onBelow: (isBelow: boolean) => void;
  children: ReactNode;
}

/** A barra de baixo cobre este pedaço da tela: o que está atrás dela ainda não foi visto. */
const BEHIND_BAR = "0px 0px -112px 0px";

/**
 * A pergunta vai se fechar, e a página encurta. Quem está no fim dela veria tudo descer debaixo do dedo: o que faltaria
 * de altura fica guardado, em branco, até a tela mudar.
 */
function holdPage(closing: HTMLElement) {
  const questions = closing.closest<HTMLElement>(`.${styles.questions}`);
  if (!questions) return;
  const { scrollHeight, clientHeight, scrollTop } = document.documentElement;
  const closed = questions.offsetHeight - closing.offsetHeight;
  const missing = closing.offsetHeight - (scrollHeight - clientHeight - scrollTop);
  // O 1 a mais é o que o navegador arredonda na altura da página.
  if (missing > 0) questions.style.minHeight = `${closed + missing + 1}px`;
}

/**
 * Pergunta que depende de outra. A página não anda até ela, porque a opção fugiria do dedo de quem ainda está marcando:
 * se abriu fora da vista, a linha de baixo avisa até a pessoa chegar lá.
 */
function Follow({ isOpen, className, onBelow, children }: FollowProps) {
  const box = useRef<HTMLDivElement>(null);
  const wasOpen = useRef(isOpen);
  const tell = useEffectEvent(onBelow);
  useLayoutEffect(() => {
    if (!isOpen && wasOpen.current && box.current) holdPage(box.current);
  }, [isOpen]);
  useEffect(() => {
    const hasOpened = isOpen && !wasOpen.current;
    wasOpen.current = isOpen;
    if (!hasOpened || !box.current) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return;
        tell(!entry.isIntersecting);
        if (entry.isIntersecting) observer.disconnect();
      },
      // Com o nome e a primeira linha à vista, já se sabe que ela existe.
      { rootMargin: BEHIND_BAR, threshold: 0.5 },
    );
    // Só depois de abrir ela tem altura.
    const opened = setTimeout(() => box.current && observer.observe(box.current), TIME.textIn);
    return () => {
      clearTimeout(opened);
      observer.disconnect();
      tell(false);
    };
  }, [isOpen]);
  return (
    <Unfold isOpen={isOpen}>
      <div ref={box} className={className}>
        {children}
      </div>
    </Unfold>
  );
}

type QuestionFieldProps = Omit<QuestionFieldsProps, "questions" | "visible" | "onBelow"> & {
  id: FieldId;
  isTitle: boolean;
};

const optionsOf = (id: ChoiceId) =>
  Object.entries<string>(intakeOptions[id]).map(([key, label]) => ({ id: key, label }));
/** Poucas palavras, que são a resposta da tela: grandes, uma por linha. As outras correm como texto. */
const LARGE: readonly FieldId[] = ["sleep", "takesMedication", "exercises", "allergy"];
/** Cabem 300 letras ou mais: numa linha só, o começo sumiria enquanto se escreve. */
const SEVERAL_LINES: readonly FieldId[] = ["activities", "conditionDetails", "dislikes"];

function QuestionField({ id, isTitle, typed, problems, context, onAnswer }: QuestionFieldProps): ReactNode {
  const field: Field = FIELDS[id];
  const { hint, example } = intakeFields[id];
  const label = id === "allergyFoods" && typed.allergy === "unsure" ? suspectedFoodsLabel : intakeFields[id].label;
  const reason = problems.find(({ fieldId }) => fieldId === id)?.reason;
  const sentences: Partial<Record<FieldId, { missing?: string; invalid?: string }>> = intake.problems;
  const problem = reason ? (sentences[id]?.[reason] ?? null) : null;
  const value = typed[id];
  const text = typeof value === "string" ? value : "";
  const write = (next: string) => onAnswer(id, next);
  const shared = { label, hideLabel: isTitle, hint, example, problem, value: text, onChange: write };

  switch (field.kind) {
    case "single":
    case "multiple": {
      const choice = id as ChoiceId;
      const layout = LARGE.includes(id) ? "stack" : "row";
      const group = { legend: label, showLegend: !isTitle, options: optionsOf(choice), layout, problem } as const;
      const chosen = Array.isArray(value) ? value : [];
      const toggle = (option: string) => onAnswer(id, toggleOption(choice, chosen, option as never));
      if (field.kind === "single") {
        const one = <ChooseOne {...group} value={text || null} onChange={write} />;
        return layout === "row" ? <Flow>{one}</Flow> : one;
      }
      return id === "conditions" ? (
        <Conditions {...group} values={chosen} onToggle={toggle} />
      ) : (
        <Flow>
          <ChooseMany {...group} values={chosen} onToggle={toggle} />
        </Flow>
      );
    }
    case "date":
      return (
        <DateField
          {...{ label, hideLabel: isTitle, hint, problem }}
          isBirthday
          names={intake.date}
          value={partsOf(text)}
          onChange={(parts) => write(writeDate(parts))}
        />
      );
    case "number":
      return <NumberField {...shared} unit={field.unit} decimals={field.decimals} />;
    case "text":
      if (SEVERAL_LINES.includes(id))
        return <LongField {...shared} lines={2} limit={field.maxLength} lettersLeft={system.lettersLeft} />;
      return <TextField {...shared} maxLength={field.maxLength} enterKeyHint="next" />;
    case "longtext":
      return (
        <LongField
          {...shared}
          hint={id === "medications" ? medicationHint[context.mode] : hint}
          lines={id === "message" ? 3 : 2}
          limit={field.maxLength}
          lettersLeft={system.lettersLeft}
        />
      );
  }
}
