"use client";

import { useEffect, useRef, useState } from "react";
import type { Day } from "@/application/contracts";
import { intake } from "@/content/intake";
import { measures as words } from "@/content/patients";
import { system } from "@/content/system";
import { isDay } from "@/domain/scheduling/time";
import { MEASURES } from "@/domain/patient/measures";
import { useGateway } from "@/features/shell";
import { useAction } from "@/features/staff/shell";
import { Button, DateField, dayOf, focusFirstProblem, NumberField, partsOf, TextField } from "@/features/ui";
import styles from "./form.module.css";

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
const toNumber = (typed: string) => Number(typed.replace(",", "."));

/** Várias medidas de uma vez, com o dia e o jeito de medir. Já abre com hoje e com o método da última vez. */
export function MeasureForm({ patientId, today, lastMethod, isOpen, onKeep, onSaved }: MeasureFormProps) {
  const gateway = useGateway("staff");
  const { run, isWorking, problem, setProblem } = useAction();
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [date, setDate] = useState(() => partsOf(today));
  const [method, setMethod] = useState(lastMethod);
  const [wrong, setWrong] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (isOpen) form.current?.querySelector("input")?.focus();
  }, [isOpen]);

  const values = MEASURES.flatMap(({ id }) => (typed[id] ? [{ measureId: id, value: toNumber(typed[id]) }] : []));

  const pointTo = (fieldId: string) => {
    setWrong(fieldId);
    requestAnimationFrame(() => focusFirstProblem(form.current ?? document));
  };

  const save = () =>
    run(async () => {
      setWrong(null);
      const day = dayOf(date);
      if (!isDay(day)) return pointTo(DAY);
      const result = await gateway.addMeasurements(patientId, { day, values, method: method.trim() || null });
      if (result.ok) return onSaved(values[0]!.measureId);
      if (result.error === "invalid" && result.fieldId) return pointTo(result.fieldId);
      setProblem(words.errors.add[result.error]);
    });

  return (
    <form
      ref={form}
      className={styles.measures}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (values.length > 0) void save();
      }}
    >
      <div className={styles.values}>
        {MEASURES.map(({ id, label, unit, decimals }) => (
          <NumberField
            key={id}
            label={label}
            unit={unit}
            decimals={decimals}
            value={typed[id] ?? ""}
            problem={wrong === id ? words.errors.add.invalid : null}
            onChange={(value) => {
              setWrong(null);
              setTyped((before) => ({ ...before, [id]: value }));
            }}
          />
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
          disabled={values.length === 0}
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
