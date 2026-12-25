"use client";

import { useEffect, useRef, useState } from "react";
import type { IntakeState, PatientAppointment, PatientError } from "@/application/contracts";
import { consent as consentWords } from "@/content/consent";
import { intake as words } from "@/content/intake";
import { system } from "@/content/system";
import { compareAnswers } from "@/domain/intake/changes";
import type { FieldId } from "@/domain/intake/fields";
import { SCREENS } from "@/domain/intake/questions";
import type { AnswerValue, IntakeContext } from "@/domain/intake/types";
import { isReadyToSend } from "@/domain/intake/validation";
import { slotAt } from "@/domain/scheduling/time";
import { paths, useGateway, useNavigation, useNow } from "@/features/shell";
import { focusFirstProblem } from "@/features/ui";
import { type Place, previousPlace, nextPlace, questionAt, startAt } from "./flow";
import { FRESH, type Moment } from "./moment";
import type { Meal } from "./scenes";
import { answersIn, forgetHidden, merge, problemsIn, toTyped, write } from "./typed";
import { usePlace } from "./use-place";
import { useSaver } from "./use-saver";

export type Closed = PatientError<"intake">;

interface IntakeOptions {
  appointment: PatientAppointment;
  start: IntakeState;
  /** As respostas não abrem mais neste aparelho. */
  onClosed: (reason: Closed) => void;
}

const whatWentWrong = () => (navigator.onLine ? system.unexpected : system.offline);

export function useIntake({ appointment, start, onClosed }: IntakeOptions) {
  const gateway = useGateway("patient");
  const navigation = useNavigation();
  const today = slotAt(useNow()).day;
  const context: IntakeContext = { mode: appointment.mode, today };

  const saver = useSaver(start);
  const [typed, setTyped] = useState(() => toTyped(start.answers));
  const latest = useRef(typed);
  const [consent, setConsent] = useState(start.consent);
  // Mandou antes e tem rascunho aberto: já há o que mandar de novo, e o texto enviado não veio.
  const [sent, setSent] = useState(start.status === "sent" && !start.screenId ? start.answers : null);
  const [meal, setMeal] = useState<Meal | null>(null);
  const [moment, setMoment] = useState(FRESH);
  const [isConnected, setConnected] = useState(true);
  const [waiting, setWaiting] = useState<"consent" | "send" | "leave" | null>(null);
  const change = (part: Partial<Moment>) => setMoment((before) => ({ ...before, ...part }));

  const keep = (next: typeof typed) => {
    latest.current = next;
    setTyped(next);
    return answersIn(next, context);
  };

  const { place, direction, go } = usePlace(startAt(start, context), (from, to) => {
    const answers = keep(
      from.view === "question" ? forgetHidden(from.screen, latest.current, context) : latest.current,
    );
    setMoment(FRESH);
    if (to.view === "question" && !to.fixing && from.view === "question")
      saver.change({ answers, screenId: to.screen });
    void saver.flush();
  });
  const answers = answersIn(typed, context);

  const refuse = (code: Closed | "consent_missing" | "conflict" | "invalid") => {
    if (code === "conflict" || code === "invalid") return change({ notice: words.errors[code] });
    if (code !== "consent_missing") return onClosed(code);
    setConsent((before) => ({ ...before, acceptedAt: null }));
    go({ view: "consent" }, "same");
    change({ notice: words.errors.consent_missing });
  };

  useEffect(() =>
    saver.listen({
      onStatus: (status) => {
        setConnected(status === "saved");
        const isSaved = status === "saved";
        setMoment((before) => ({
          ...before,
          isSaved: before.hasAnswered && isSaved,
          // Chegou: dizer que ainda falta salvar passaria a ser mentira.
          notice: isSaved && before.notice === words.saving.waiting ? null : before.notice,
        }));
      },
      onOther: (common, theirs) => {
        const mine = answersIn(latest.current, context);
        const unfinished = Object.entries(latest.current).filter(([id]) => mine[id] === undefined);
        const merged = keep({ ...Object.fromEntries(unfinished), ...toTyped(merge(common, theirs, mine)) });
        change({ notice: words.errors.conflict });
        return { answers: merged, screenId: place.view === "question" ? place.screen : "message" };
      },
      onRefused: refuse,
    }),
  );

  useEffect(() => {
    if (moment.checks > 0) focusFirstProblem();
  }, [moment.checks]);

  /** Uma espera por vez. O que falhar por rede vira aviso, e nada do que está na tela se perde. */
  const during = async (what: NonNullable<typeof waiting>, work: () => Promise<void>) => {
    if (waiting) return;
    setWaiting(what);
    change({ notice: null });
    try {
      await work();
    } catch {
      change({ notice: whatWentWrong() });
    } finally {
      setWaiting(null);
    }
  };

  const send = () =>
    during("send", async () => {
      const result = await saver.send(answers);
      if (result.ok) {
        setSent(answers);
        return go({ view: "done" });
      }
      const wrong = SCREENS.find(({ questions }) => questions.some(({ id }) => id === result.fieldId));
      if (result.error !== "invalid" || !wrong || wrong.id === "consent") return refuse(result.error);
      go(questionAt(wrong.id, 1, place.view === "review"));
      change({ checks: 1, notice: words.errors.invalid });
    });

  return {
    place,
    direction,
    context,
    typed,
    answers,
    consent,
    meal,
    moment,
    isConnected,
    waiting,
    canSend: isReadyToSend(answers, context),
    hasChanges: !sent || compareAnswers(sent, answers).length > 0,
    problems: place.view === "question" ? problemsIn(place.screen, typed, context) : [],

    answer(id: FieldId, value: AnswerValue) {
      const next = keep(write(latest.current, id, value));
      change({ hasAnswered: true, notice: null });
      if (place.view === "question") saver.change({ answers: next, screenId: place.screen });
    },
    setMeal,
    setBelow: (hasMoreBelow: boolean) => change({ hasMoreBelow }),
    accept: () =>
      during("consent", async () => {
        const accepted = await gateway.acceptConsent(consent.version);
        if (accepted.ok) {
          const known = { version: consent.version, acceptedAt: accepted.value.acceptedAt };
          setConsent(known);
          return go(startAt({ ...start, consent: known }, context), "same");
        }
        if (accepted.error === "closed") return onClosed("closed");
        const fresh = await gateway.intake();
        if (!fresh.ok) return onClosed(fresh.error);
        setConsent(fresh.value.consent);
        change({ notice: consentWords.errors.stale_version });
      }),
    advance() {
      if (place.view !== "question") return;
      if (problemsIn(place.screen, typed, context).length > 0) return change({ checks: moment.checks + 1 });
      const next = nextPlace(place, answers, context);
      if (next) go(next, place.fixing && next.view === "review" ? "same" : "new");
      else void send();
    },
    back() {
      const previous = place.view === "question" && previousPlace(place, answers, context);
      if (previous) go(previous, "same");
    },
    send,
    askToLeave: () => change({ isLeaving: true }),
    stay: () => change({ isLeaving: false, hasStayed: true, notice: null }),
    leave: () =>
      during("leave", async () => {
        if (await saver.flush()) navigation.push(paths.appointment);
        else change({ notice: words.saving.waiting });
      }),
    exit: () => navigation.push(paths.appointment),
    open: (to: Place) => go(to),
  };
}

export type Intake = ReturnType<typeof useIntake>;
