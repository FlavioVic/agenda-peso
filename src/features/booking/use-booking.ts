"use client";

import { useEffect, useRef, useState } from "react";
import type { BookingOptions, PatientAppointment, PatientError, Slot } from "@/application/contracts";
import { booking as words } from "@/content/booking";
import { system } from "@/content/system";
import { paths, useGateway, useNavigation } from "@/features/shell";
import { focusFirstProblem } from "@/features/ui";
import { type Choice, choose, firstChoice, kindOf, withTaken } from "./choice";
import { type Person, type PersonProblems, problemsOf, REMEDIES } from "./person";
import { useLinks } from "./use-links";
import { useSteps } from "./use-steps";

/** O que uma tentativa deixou na tela. Some quando a pessoa muda o que estava errado. */
interface Trouble {
  /** Acima do botão, dito também em voz alta. */
  status: string | null;
  person: PersonProblems;
  hours: string | null;
  /** Por aqui não dá mais: a ação vira falar com o consultório. */
  mustTalk: boolean;
}
const CALM: Trouble = { status: null, person: {}, hours: null, mustTalk: false };

/** Marcar, do primeiro toque ao link guardado. As telas só mostram o que sai daqui. */
export function useBooking(initial: BookingOptions) {
  const gateway = useGateway("patient");
  const navigation = useNavigation();
  const take = useLinks();
  const [fresh, setFresh] = useState(initial);
  const [taken, setTaken] = useState<Slot[]>([]);
  const options = withTaken(fresh, taken);
  const [choice, setChoice] = useState(() => firstChoice(initial));
  const [person, setPerson] = useState<Person>({ name: "", phone: "" });
  const [trouble, setTrouble] = useState(CALM);
  const [isBooking, setBooking] = useState(false);
  const [booked, setBooked] = useState<PatientAppointment | null>(null);
  /** Uma por visita. Repetir com a mesma chave nunca marca duas consultas. */
  const key = useRef<string | null>(null);

  const steps = useSteps({
    onReturn(to) {
      // Já marcou: voltar mostra a consulta, e não um formulário que marcaria outra.
      if (booked || to === "booked") navigation.replace(paths.appointment);
      else if (to === "time" || choice.start !== null) return false;
      else if (steps.step === "time") window.history.back();
      return true;
    },
  });

  // Depois do título da tela, que também pede o foco: vale o que a pessoa precisa resolver.
  useEffect(() => {
    if (trouble.hours || trouble.person.name || trouble.person.phone) focusFirstProblem();
  }, [trouble, steps.step]);

  const loseHour = async (code: PatientError<"book">, slot: Slot) => {
    const lost = code === "slot_taken" ? [...taken, slot] : taken;
    const now = await gateway.bookingOptions().catch(() => fresh);
    setFresh(now);
    setTaken(lost);
    setChoice(choose(withTaken(now, lost), choice, { start: null }, lost));
    setTrouble({ ...CALM, hours: words.errors[code] });
    steps.back();
  };

  const refuse = async (code: PatientError<"book">, slot: Slot) => {
    const remedy = REMEDIES[code];
    if (remedy.kind === "field") setTrouble({ ...CALM, person: { [remedy.field]: words.errors[code] } });
    else if (remedy.kind === "talk") setTrouble({ ...CALM, status: words.errors[code], mustTalk: true });
    else await loseHour(code, slot);
  };

  const send = async (slot: Slot) => {
    const { kind, mode } = choice;
    key.current ??= crypto.randomUUID();
    const answer = await gateway.book({ ...slot, kind, mode, ...person, idempotencyKey: key.current });
    if (!answer.ok) return refuse(answer.error, slot);
    await take.fetchLinks();
    setBooked(answer.value);
    steps.go("booked", "replace");
  };

  return {
    ...steps,
    options,
    offer: kindOf(options, choice.kind),
    choice,
    taken,
    person,
    trouble,
    isBooking,
    booked,
    take,
    change(wish: Partial<Choice>) {
      setChoice(choose(options, choice, wish, taken));
      setTrouble(CALM);
    },
    write(part: Partial<Person>) {
      setPerson((before) => ({ ...before, ...part }));
      setTrouble(CALM);
    },
    async book() {
      const { day, start } = choice;
      if (isBooking || day === null || start === null) return;
      const problems = problemsOf(person);
      if (problems.name || problems.phone) return setTrouble({ ...CALM, person: problems });
      setTrouble(CALM);
      setBooking(true);
      try {
        await send({ day, start });
      } catch {
        // Rede ou defeito. Tudo fica como está, e o mesmo botão tenta de novo.
        setTrouble({ ...CALM, status: navigator.onLine ? system.unexpected : words.offline });
      } finally {
        setBooking(false);
      }
    },
  };
}

export type Booking = ReturnType<typeof useBooking>;
