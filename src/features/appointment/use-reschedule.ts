"use client";

import { useEffect, useRef, useState } from "react";
import type { Day, Minutes, PatientAppointment, PatientError, ScreenInitials, Slot } from "@/application/contracts";
import { appointment as words } from "@/content/appointment";
import { TIME } from "@/design/tokens";
import { paths, useGateway, useNavigation, useNow } from "@/features/shell";
import { focusFirstProblem } from "@/features/ui";
import { changeDay, type Choice, firstDay, withLost, without } from "./choice";
import { rememberMove } from "./just-moved";
import { momentOf } from "./moment";
import { whatWentWrong } from "./trouble";

/** Quanto a hora nova fica sozinha na tela, com o peso assentando, antes de o resto da consulta voltar. */
const SETTLES = TIME.turn;

/** Mudar a hora da mesma consulta, com as mesmas respostas e o mesmo link. */
export function useReschedule({ appointment, days: offered }: ScreenInitials["RescheduleScreen"]) {
  const gateway = useGateway("patient");
  const navigation = useNavigation();
  const now = useNow();
  const [fresh, setFresh] = useState(offered);
  const [lost, setLost] = useState<Slot[]>([]);
  const days = withLost(appointment.status === "confirmed" ? without(fresh, appointment) : fresh, lost);
  const [choice, setChoice] = useState<Choice>(() => ({ day: firstDay(days, appointment.day), start: null }));
  const [hoursProblem, setHoursProblem] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [isMoving, setMoving] = useState(false);
  const [moved, setMoved] = useState<PatientAppointment | null>(null);
  const [isRefused, setRefused] = useState(false);
  const isBusy = useRef(false);

  const moment = momentOf(appointment, now);
  const canMove = !isRefused && (moment.name === "coming" ? moment.canChange : moment.name === "cancelled_by_practice");

  // Já passou, ou ela mesma cancelou: aqui não há o que mudar, e a página da consulta sabe dizer.
  const isElsewhere = moment.name === "past" || moment.name === "cancelled";
  useEffect(() => {
    if (isElsewhere) navigation.replace(paths.appointment);
  }, [isElsewhere, navigation]);
  useEffect(() => {
    if (hoursProblem) focusFirstProblem();
  }, [hoursProblem]);
  useEffect(() => {
    if (!moved) return;
    const settled = setTimeout(() => navigation.replace(paths.appointment), SETTLES);
    return () => clearTimeout(settled);
  }, [moved, navigation]);

  const refuse = async (code: PatientError<"reschedule">, slot: Slot) => {
    if (code === "not_found") return navigation.replace(paths.appointment);
    if (code === "too_late") return setRefused(true);
    setFresh(await gateway.rescheduleOptions().catch(() => fresh));
    setLost((before) => [...before, slot]);
    setChoice({ day: slot.day, start: null });
    setHoursProblem(words.reschedule.errors[code]);
  };

  const calm = () => {
    setHoursProblem(null);
    setStatus(null);
  };

  return {
    appointment,
    days,
    choice,
    lost,
    hoursProblem,
    status,
    isMoving,
    canMove,
    moved,
    pickDay(day: Day) {
      calm();
      setChoice((before) => changeDay(days, before, day));
    },
    pickStart(start: Minutes) {
      calm();
      setChoice((before) => ({ ...before, start }));
    },
    keep: () => navigation.replace(paths.appointment),
    async move() {
      const { day, start } = choice;
      if (isBusy.current || day === null || start === null) return;
      isBusy.current = true;
      setMoving(true);
      calm();
      try {
        const answer = await gateway.reschedule({ day, start });
        if (!answer.ok) return await refuse(answer.error, { day, start });
        rememberMove(answer.value);
        setMoved(answer.value);
      } catch (error) {
        setStatus(whatWentWrong(error));
      } finally {
        isBusy.current = false;
        setMoving(false);
      }
    },
  };
}

export type Reschedule = ReturnType<typeof useReschedule>;
