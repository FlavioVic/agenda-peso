"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { intake, intakeFields, intakeOptions, medicationHint, suspectedFoodsLabel } from "@/content/intake";
import { system } from "@/content/system";
import { type ChoiceId, type Field, type FieldId, FIELDS } from "@/domain/intake/fields";
import { TIME } from "@/design/tokens";
import type { Question } from "@/domain/intake/questions";
import { toggleOption } from "@/domain/intake/screens";
import type { AnswerValue, IntakeContext } from "@/domain/intake/types";
import type { Problem } from "@/domain/intake/validation";
import { ChooseMany, ChooseOne, DateField, LongField, NumberField, partsOf, TextField, Unfold } from "@/features/ui";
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
}

/** As perguntas de uma tela, uma embaixo da outra. A primeira é o próprio título. */
export function QuestionFields({ questions, visible, ...props }: QuestionFieldsProps) {
  return (
    <div className={styles.questions}>
      {questions.map((question, index) => {
        const field = <QuestionField {...props} id={question.id} isTitle={index === 0 && question.id !== "weight"} />;
        const after = index > 0 ? styles.after : undefined;
        return question.when ? (
          <Follow key={question.id} className={after} isOpen={visible.includes(question)}>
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
  children: ReactNode;
}

/** Pergunta que depende de outra. Abriu fora da vista: a página anda até ela, senão ninguém saberia que existe. */
function Follow({ isOpen, className, children }: FollowProps) {
  const box = useRef<HTMLDivElement>(null);
  const wasOpen = useRef(isOpen);
  useEffect(() => {
    const hasOpened = isOpen && !wasOpen.current;
    wasOpen.current = isOpen;
    if (!hasOpened) return;
    // Só depois de abrir ela tem altura.
    const opened = setTimeout(() => box.current?.scrollIntoView({ block: "nearest" }), TIME.textIn);
    return () => clearTimeout(opened);
  }, [isOpen]);
  return (
    <Unfold isOpen={isOpen}>
      <div ref={box} className={className}>
        {children}
      </div>
    </Unfold>
  );
}

type QuestionFieldProps = Omit<QuestionFieldsProps, "questions" | "visible"> & { id: FieldId; isTitle: boolean };

const optionsOf = (id: ChoiceId) =>
  Object.entries<string>(intakeOptions[id]).map(([key, label]) => ({ id: key, label }));
/** Poucas palavras, que são a resposta da tela: grandes, uma por linha. As outras correm como texto. */
const LARGE: readonly FieldId[] = ["sleep", "takesMedication", "exercises", "allergy"];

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
      return (
        <div className={layout === "row" ? styles.flow : undefined}>
          {field.kind === "single" ? (
            <ChooseOne {...group} value={text || null} onChange={write} />
          ) : (
            <ChooseMany
              {...group}
              values={chosen}
              onToggle={(option) => onAnswer(id, toggleOption(choice, chosen, option as never))}
            />
          )}
        </div>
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
