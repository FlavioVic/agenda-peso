"use client";

import { useState } from "react";
import type { Day } from "@/application/contracts";
import { consent } from "@/content/consent";
import { measures as words } from "@/content/patients";
import { system } from "@/content/system";
import { MEASURES } from "@/domain/patient/measures";
import { useGateway } from "@/features/shell";
import { useAction } from "@/features/staff/shell";
import { Button, Disclosure, focusFirstProblem, NumberField, TextField } from "@/features/ui";
import styles from "./measures.module.css";

const toNumber = (typed: string) => Number(typed.replace(",", "."));

/** Fechada por padrão: quem tem relação difícil com o próprio peso não pode encontrar um campo de peso aberto na mesa. */
export function Measures({ patientId, day }: { patientId: string; day: Day }) {
  const gateway = useGateway("staff");
  const { run, isWorking, problem, setProblem } = useAction();
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [method, setMethod] = useState("");
  const [wrong, setWrong] = useState<string | null>(null);
  const [isSaved, setSaved] = useState(false);

  const values = MEASURES.flatMap(({ id }) => (typed[id] ? [{ measureId: id, value: toNumber(typed[id]) }] : []));

  const save = () =>
    run(async () => {
      setWrong(null);
      const result = await gateway.addMeasurements(patientId, { day, values, method: method.trim() || null });
      if (result.ok) {
        setTyped({});
        return setSaved(true);
      }
      if (result.error === "invalid" && result.fieldId) {
        setWrong(result.fieldId);
        return requestAnimationFrame(() => focusFirstProblem());
      }
      setProblem(words.errors.add[result.error]);
    });

  return (
    <Disclosure open={words.add} close={consent.readLess}>
      <form
        className={styles.form}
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
                setSaved(false);
                setWrong(null);
                setTyped((before) => ({ ...before, [id]: value }));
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
        <Button type="submit" look="quiet" disabled={values.length === 0} waiting={isWorking ? system.working : null}>
          {words.submit}
        </Button>
        <p role="status" className={problem ? styles.problem : styles.saved}>
          {problem ?? (isSaved ? words.done : null)}
        </p>
      </form>
    </Disclosure>
  );
}
