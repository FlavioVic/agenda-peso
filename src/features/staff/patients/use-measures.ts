"use client";

import { useState } from "react";
import type { Day } from "@/application/contracts";
import { measures as words } from "@/content/patients";
import { MEASURES } from "@/domain/patient/measures";
import { useGateway } from "@/features/shell";
import { useAction } from "@/features/staff/shell";

const toNumber = (typed: string) => Number(typed.replace(",", "."));

/** As medidas que se está escrevendo, na ficha ou na consulta aberta. */
export function useMeasures(patientId: string, lastMethod = "") {
  const gateway = useGateway("staff");
  const { run, isWorking, problem, setProblem } = useAction();
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [method, setMethod] = useState(lastMethod);
  /** O campo recusado. */
  const [wrong, setWrong] = useState<string | null>(null);
  /** Uma por lista preenchida: se a resposta se perder, o segundo toque não anota tudo de novo. */
  const [attempt, setAttempt] = useState(() => crypto.randomUUID());

  const values = MEASURES.flatMap(({ id }) => (typed[id] ? [{ measureId: id, value: toNumber(typed[id]) }] : []));

  /** As medidas anotadas, ou nada quando alguma coisa foi recusada. */
  const save = (day: Day) =>
    run(async () => {
      setWrong(null);
      const input = { day, values, method: method.trim() || null, idempotencyKey: attempt };
      const result = await gateway.addMeasurements(patientId, input);
      if (result.ok) {
        setAttempt(crypto.randomUUID());
        return values;
      }
      if (result.error === "invalid" && result.fieldId) setWrong(result.fieldId);
      else setProblem(words.errors.add[result.error]);
      return undefined;
    });

  return {
    ...{ method, setMethod, wrong, setWrong, isWorking, problem, save },
    isEmpty: values.length === 0,
    clear: () => setTyped({}),
    /** O que o campo de cada medida precisa. */
    fields: MEASURES.map(({ id, label, unit, decimals }) => ({
      ...{ id, label, unit, decimals, value: typed[id] ?? "" },
      problem: wrong === id ? words.errors.add.invalid : null,
      onChange: (value: string) => {
        setWrong(null);
        setTyped((before) => ({ ...before, [id]: value }));
      },
    })),
  };
}
