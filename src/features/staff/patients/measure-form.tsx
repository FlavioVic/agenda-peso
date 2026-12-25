"use client";

import { useEffect, useRef, useState } from "react";
import type { Day } from "@/application/contracts";
import { intake } from "@/content/intake";
import { measures as words } from "@/content/patients";
import { system } from "@/content/system";
import { isDay } from "@/domain/scheduling/time";
import { Button, DateField, dayOf, focusFirstProblem, NumberField, partsOf, TextField } from "@/features/ui";
import styles from "./form.module.css";
import { useMeasures } from "./use-measures";

interface MeasureFormProps {
  patientId: string;
  today: Day;
  /** O da última vez: quase sempre é o mesmo aparelho, e escrever de novo é o que faz a pessoa pular o campo. */
  lastMethod: string;
  isOpen: boolean;
  onKeep: () => void;
  /** Recebe a primeira medida anotada, para a tela mostrar o que acabou de entrar. */
  onSaved: (measureId: string) => void;
}

const DAY = "day";

/** Várias medidas de uma vez, com o dia e o jeito de medir. Já abre com hoje e com o método da última vez. */
export function MeasureForm({ patientId, today, lastMethod, isOpen, onKeep, onSaved }: MeasureFormProps) {
  const { fields, method, setMethod, wrong, setWrong, isEmpty, isWorking, problem, save } = useMeasures(
    patientId,
    lastMethod,
  );
  const [date, setDate] = useState(() => partsOf(today));
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (isOpen) form.current?.querySelector("input")?.focus();
  }, [isOpen]);
  useEffect(() => {
    if (wrong) focusFirstProblem(form.current ?? document);
  }, [wrong]);

  const submit = async () => {
    const day = dayOf(date);
    if (!isDay(day)) return setWrong(DAY);
    const saved = await save(day);
    if (saved) onSaved(saved[0]!.measureId);
  };

  return (
    <form
      ref={form}
      className={styles.measures}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (!isEmpty) void submit();
      }}
    >
      <div className={styles.values}>
        {fields.map(({ id, ...field }) => (
          <NumberField key={id} {...field} />
        ))}
      </div>
      <div className={styles.how}>
        <DateField
          label={words.day}
          hideLabel
          names={intake.date}
          value={date}
          problem={wrong === DAY ? intake.problems.birthDate.invalid : null}
          onChange={(value) => {
            setWrong(null);
            setDate(value);
          }}
        />
        <TextField
          label={words.method}
          example={words.methodExample}
          maxLength={60}
          value={method}
          onChange={setMethod}
        />
      </div>
      <div role="alert" className={styles.problem}>
        {problem}
      </div>
      <div className={styles.answers}>
        <Button
          type="submit"
          look="quiet"
          disabled={isEmpty}
          waiting={isWorking ? system.working : null}
          reserve={[system.working]}
        >
          {words.submit}
        </Button>
        <Button look="text" disabled={isWorking} onClick={onKeep}>
          {words.keep}
        </Button>
      </div>
    </form>
  );
}
