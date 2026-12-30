"use client";

import { useState } from "react";
import type { FirstAccessInput } from "@/application/contracts";
import { signIn } from "@/content/sign-in";
import { minuteAfter, useGateway, whatWentWrong } from "@/features/shell";

const words = signIn.first;

export type Field = keyof FirstAccessInput;
type Problems = Partial<Record<Field, string>>;

/** O que cada passo pede, na ordem em que se responde. */
const STEPS = {
  secret: ["setupCode", "password"],
  person: ["professionalName", "professionalCrn", "city", "privacyContact"],
} as const satisfies Record<string, readonly Field[]>;
type Step = keyof typeof STEPS;

const EMPTY: FirstAccessInput = {
  setupCode: "",
  password: "",
  professionalName: "",
  professionalCrn: "",
  city: "",
  privacyContact: "",
};

/** Consultório recém-instalado: primeiro o código e a senha, depois quem atende. Só o fim vai ao servidor. */
export function useFirstAccess() {
  const gateway = useGateway("staff");
  const [step, setStep] = useState<Step>("secret");
  const [written, setWritten] = useState(EMPTY);
  const [problems, setProblems] = useState<Problems>({});
  const [isSending, setSending] = useState(false);
  const [isIn, setIn] = useState(false);
  // A resposta que se perdeu pode ter criado a senha. Aí o código não serve mais, e o painel diz se a pessoa entrou.
  const [mayBeIn, setMayBeIn] = useState(false);

  /** Mostra o problema na tela em que o campo está. */
  const refuse = (field: Field, problem: string) => {
    setStep(STEPS.secret.some((other) => other === field) ? "secret" : "person");
    setProblems({ [field]: problem });
  };

  const send = async () => {
    setSending(true);
    try {
      const result = await gateway.firstAccess(written);
      if (result.ok || (mayBeIn && result.error === "wrong")) return setIn(true);
      const { errors } = words;
      if (result.error === "weak") return refuse("password", errors.weak);
      if (result.error === "wrong") return refuse("setupCode", errors.wrong);
      if (result.error === "locked") return refuse("setupCode", errors.locked(minuteAfter(result.retryAt ?? null)));
      refuse(STEPS.person.find((field) => field === result.fieldId) ?? "professionalName", errors.invalid);
    } catch (error) {
      setMayBeIn(true);
      refuse(step === "secret" ? "setupCode" : "privacyContact", whatWentWrong(error));
    } finally {
      setSending(false);
    }
  };

  const submit = async () => {
    if (isSending || isIn) return;
    const missing = STEPS[step].filter((field) => !written[field].trim());
    setProblems(Object.fromEntries(missing.map((field) => [field, words.missing[field]])));
    if (missing.length > 0) return;
    if (step === "secret") setStep("person");
    else await send();
  };

  return {
    ...{ step, written, problems, submit, isSending, isIn },
    write: (field: Field) => (text: string) => {
      setWritten((before) => ({ ...before, [field]: text }));
      setProblems({});
    },
    back: () => setStep("secret"),
  };
}
