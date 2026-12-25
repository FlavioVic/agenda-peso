"use client";

import { useEffect, useState } from "react";
import type { Day } from "@/application/contracts";
import { consent } from "@/content/consent";
import { measures as words } from "@/content/patients";
import { system } from "@/content/system";
import { useMeasures } from "@/features/staff/patients/use-measures";
import { Button, Disclosure, focusFirstProblem, NumberField, TextField } from "@/features/ui";
import styles from "./measures.module.css";

/** Fechada por padrão: quem tem relação difícil com o próprio peso não pode encontrar um campo de peso aberto na mesa. */
export function Measures({ patientId, day }: { patientId: string; day: Day }) {
  const { fields, method, setMethod, wrong, isEmpty, isWorking, problem, clear, save } = useMeasures(patientId);
  const [isSaved, setSaved] = useState(false);

  useEffect(() => {
    if (wrong) focusFirstProblem();
  }, [wrong]);

  const submit = async () => {
    if (!(await save(day))) return;
    clear();
    setSaved(true);
  };

  return (
    <Disclosure open={words.add} close={consent.readLess}>
      <form
        className={styles.form}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (!isEmpty) void submit();
        }}
      >
        <div className={styles.values}>
          {fields.map(({ id, onChange, ...field }) => (
            <NumberField
              key={id}
              {...field}
              onChange={(value) => {
                setSaved(false);
                onChange(value);
              }}
            />
          ))}
        </div>
        <TextField
          label={words.method}
          example={words.methodExample}
          maxLength={60}
          value={method}
          onChange={setMethod}
        />
        <Button type="submit" look="quiet" disabled={isEmpty} waiting={isWorking ? system.working : null}>
          {words.submit}
        </Button>
        <p role="status" className={problem ? styles.problem : styles.saved}>
          {problem ?? (isSaved ? words.done : null)}
        </p>
      </form>
    </Disclosure>
  );
}
