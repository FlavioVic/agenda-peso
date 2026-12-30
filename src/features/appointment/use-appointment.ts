"use client";

import { useEffect, useRef, useState } from "react";
import type { PatientAppointment } from "@/application/contracts";
import { appointment as words } from "@/content/appointment";
import { minuteAfter, paths, useGateway, useNavigation, useNow, whatWentWrong } from "@/features/shell";
import { focusFirstProblem } from "@/features/ui";
import { forgetMove, wasMovedTo } from "./just-moved";
import { momentOf } from "./moment";
import { useDraft } from "./use-draft";
import { useFresh } from "./use-fresh";
import { useLink } from "./use-link";
import { useSteps } from "./use-steps";

export type Waiting = "cancel" | "send" | "hide" | "replace" | "unlock";

/** A consulta do link, e tudo o que a pessoa resolve nela sem ajuda. As telas só mostram o que sai daqui. */
export function useAppointment(initial: PatientAppointment | null) {
  const gateway = useGateway("patient");
  const navigation = useNavigation();
  const now = useNow();
  const { isOnline } = useFresh();
  // O que mudou aqui vale até a página trazer outra consulta: a do servidor é sempre a mais nova.
  const [changed, setChanged] = useState<{ from: typeof initial; to: typeof initial } | null>(null);
  const appointment = changed?.from === initial ? changed.to : initial;
  const change = (part: Partial<PatientAppointment>) =>
    setChanged({ from: initial, to: appointment && { ...appointment, ...part } });
  const loseLink = () => setChanged({ from: initial, to: null });

  const moment = appointment && momentOf(appointment, now);
  const link = useLink(appointment, moment?.name === "coming");
  const draft = useDraft(appointment);
  const steps = useSteps();
  /** Acabou de mudar de hora, na página anterior. */
  const [hasLanded] = useState(() => initial !== null && wasMovedTo(initial));
  const [news, setNews] = useState(() => (hasLanded && initial ? words.reschedule.done(initial) : null));
  const [waiting, setWaiting] = useState<Waiting | null>(null);
  const [digits, setDigits] = useState("");
  const [refusal, setRefusal] = useState<{ text: string; isLocked: boolean } | null>(null);
  /** Muda quando uma pergunta foi respondida, aqui ou na página anterior: ela se fecha, e o foco volta ao título. */
  const [answered, setAnswered] = useState(hasLanded ? 1 : 0);
  /** Escondeu agora: não há o que esconder de novo. */
  const [isHidden, setHidden] = useState(false);
  const isBusy = useRef(false);

  useEffect(forgetMove, []);
  useEffect(() => {
    if (answered > 0) document.querySelector("h1")?.focus({ preventScroll: true });
  }, [answered]);
  useEffect(() => {
    if (refusal) focusFirstProblem();
  }, [refusal]);

  const during = async (what: Waiting, work: () => Promise<void>) => {
    if (isBusy.current) return;
    isBusy.current = true;
    setWaiting(what);
    setNews(null);
    try {
      await work();
    } catch (error) {
      setNews(whatWentWrong(error));
    } finally {
      isBusy.current = false;
      setWaiting(null);
    }
  };
  const settle = (text: string) => {
    setNews(text);
    setAnswered((count) => count + 1);
  };

  const replaceLink = async () => {
    const replaced = await gateway.replaceLink();
    if (replaced.ok) {
      link.replace(replaced.value);
      return settle(words.wrongPerson.done);
    }
    if (replaced.error === "not_found") return loseLink();
    setDigits("");
    setRefusal(null);
    steps.openUnlock();
  };

  return {
    appointment,
    moment,
    link,
    steps,
    waiting,
    answered,
    hasLanded,
    digits,
    refusal,
    isHidden,
    canSend: draft.ready !== null,
    /** Sem pergunta ao servidor: o arquivo é sempre o da consulta deste aparelho. */
    calendar: navigation.href(paths.calendar),
    status: news ?? (isOnline ? (link.copy === "copied" ? words.link.copied : null) : words.offline),

    cancel: () =>
      during("cancel", async () => {
        const cancelled = await gateway.cancel();
        if (cancelled.ok)
          return change({ status: "cancelled", cancelledByPractice: false, canChange: false, intake: "closed" });
        if (cancelled.error === "not_found") return loseLink();
        change({ canChange: false });
        settle(words.cancel.errors.too_late);
      }),
    sendPart: () =>
      during("send", async () => {
        if (!appointment || !draft.ready) return;
        const sent = await gateway.submitIntake(draft.ready);
        // Mudou em outro aparelho, ou falta alguma coisa: quem sabe mostrar isso são as perguntas.
        if (!sent.ok) return navigation.push(paths.intake);
        draft.forget();
        change({ intake: "sent" });
        settle(words.answers.sent(appointment.professionalName));
      }),
    hide: () =>
      during("hide", async () => {
        await gateway.lockAnswers();
        setHidden(true);
        draft.forget();
        settle(words.hide.done);
      }),
    replaceLink: () => during("replace", replaceLink),
    copyLink() {
      setNews(null);
      void link.copyLink();
    },

    write(typed: string) {
      setDigits(typed);
      setRefusal(null);
    },
    /** Abriu: aparece o que ficou combinado ou, antes da consulta, acontece a troca que a pessoa já confirmou. */
    unlock: () =>
      during("unlock", async () => {
        const unlocked = await gateway.unlockAnswers(digits);
        if (!unlocked.ok) {
          const { wrong, locked } = words.unlock.errors;
          const isLocked = unlocked.error === "locked";
          return setRefusal({ text: isLocked ? locked(minuteAfter(unlocked.retryAt)) : wrong, isLocked });
        }
        setHidden(false);
        if (moment?.name === "coming") {
          steps.leaveUnlock();
          return replaceLink();
        }
        const opened = await gateway.appointment();
        steps.leaveUnlock();
        setChanged({ from: initial, to: opened });
      }),
  };
}

export type Visit = ReturnType<typeof useAppointment>;
