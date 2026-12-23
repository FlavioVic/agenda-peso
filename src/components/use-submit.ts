"use client";

import { unstable_rethrow } from "next/navigation";
import { useState, useTransition } from "react";

const UNREACHABLE = "Não deu para falar com o servidor. Confira a conexão e tente de novo; o que você preencheu continua aqui.";

/**
 * Executa uma ação do servidor sem perder o formulário se a conexão falhar.
 * O redirecionamento do Next chega como exceção e precisa seguir adiante.
 */
export function useSubmit() {
  const [pending, startTransition] = useTransition();
  const [failure, setFailure] = useState("");
  const submit = (work: () => Promise<void>) =>
    startTransition(async () => {
      setFailure("");
      try {
        await work();
      } catch (error) {
        unstable_rethrow(error);
        setFailure(UNREACHABLE);
      }
    });
  return { pending, failure, submit };
}
