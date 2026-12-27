"use client";

import { useState } from "react";
import type { Day, Minutes, Mode, Slot, VisitKind, WeekView } from "@/application/contracts";
import { agenda } from "@/content/agenda";
import { parseName } from "@/domain/patient/name";
import { parsePhone } from "@/domain/patient/phone";
import { useGateway } from "@/features/shell";
import { useAction } from "@/features/staff/shell";
import type { Known } from "./called";
import { checkFitIn, type Sketch } from "./sketch";

const { errors } = agenda.fitIn;

export interface Newcomer {
  name: string;
  phone: string;
}

interface Written {
  query: string;
  /** Quem já tem ficha. */
  known: Known | null;
  /** Quem ainda não tem. */
  newcomer: Newcomer | null;
  /** Nulo enquanto a pessoa não escolhe: vale o palpite. */
  kind: VisitKind | null;
  mode: Mode;
  /** Uma chave por tentativa: se a resposta se perder, o segundo toque não marca duas vezes. */
  attempt: string;
}

const blank = (): Written => ({
  query: "",
  known: null,
  newcomer: null,
  kind: null,
  mode: "in_person",
  attempt: crypto.randomUUID(),
});

export type FitInProblems = Partial<Record<keyof Newcomer, string>>;

/** Quem nunca veio faz a primeira; quem já veio, retorno. */
const guessKind = ({ known, newcomer }: Written): VisitKind =>
  newcomer || (known && !known.lastVisit) ? "first" : "return";

const problemsOf = ({ name, phone }: Newcomer): FitInProblems => ({
  ...(!parseName(name) && { name: errors.invalid_name }),
  ...(!parsePhone(phone) && { phone: errors.invalid_phone }),
});

/** O encaixe que se está escrevendo. Mora acima do painel: tocar noutra hora da semana muda a hora e guarda o nome. */
export function useFitIn(
  { days, durations, bufferMinutes }: WeekView,
  slot: { day: Day; start: Minutes | null } | null,
  refresh: () => void,
) {
  const gateway = useGateway("staff");
  const action = useAction();
  const [written, setWritten] = useState<Written | null>(null);
  const [problems, setProblems] = useState<FitInProblems>({});
  const [made, setMade] = useState<{ id: string; name: string; slot: Slot } | null>(null);

  const current = written ?? EMPTY;
  const kind = current.kind ?? guessKind(current);
  const name = current.known?.name ?? current.newcomer?.name ?? "";
  const start = slot?.start ?? null;
  const visit = slot && start !== null ? { day: slot.day, start, end: start + durations[kind] } : null;
  const check = visit ? checkFitIn(days, visit.day, visit, bufferMinutes) : null;

  const write = (change: Partial<Written>) => {
    // Escreveu outra coisa, é outro encaixe. Só a hora muda sem trocar a chave: aí o servidor leva a mesma consulta.
    setWritten((before) => ({ ...(before ?? blank()), ...change, attempt: crypto.randomUUID() }));
    setProblems({});
    action.setProblem(null);
  };

  const reset = () => {
    setWritten(null);
    setProblems({});
    setMade(null);
    action.setProblem(null);
  };

  const book = () =>
    action.run(async () => {
      if (!visit || !written) return;
      const { known, newcomer, mode, attempt } = written;
      const wrong = newcomer ? problemsOf(newcomer) : {};
      setProblems(wrong);
      if (Object.keys(wrong).length > 0 || (!known && !newcomer)) return;
      const slot = { day: visit.day, start: visit.start };
      const patient = known ? { id: known.id } : newcomer!;
      const result = await gateway.createAppointment({ ...slot, kind, mode, patient, idempotencyKey: attempt });
      if (result.ok) {
        setMade({ id: result.value.id, name, slot });
        return refresh();
      }
      const { error } = result;
      if (error === "invalid_name") return setProblems({ name: errors[error] });
      if (error === "invalid_phone") return setProblems({ phone: errors[error] });
      if (error === "not_found") setWritten({ ...written, known: null });
      action.setProblem(errors[error]);
      // Quem chegou antes aparece na semana, embaixo da frase que conta.
      if (error === "slot_taken") refresh();
    });

  const sketch: Sketch | null = visit && !made ? { type: "visit", name, collides: check!.collides, ...visit } : null;
  return { ...action, ...current, kind, name, check, sketch, made, problems, write, reset, book };
}

const EMPTY: Written = { query: "", known: null, newcomer: null, kind: null, mode: "in_person", attempt: "" };

export type FitInForm = ReturnType<typeof useFitIn>;
