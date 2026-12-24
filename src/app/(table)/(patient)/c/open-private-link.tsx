"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { Busy } from "@/app/_client/busy";
import { system } from "@/content/system";
import { paths } from "@/features/shell";
import { CrashScreen, OpeningLink } from "@/features/system";
import { openLink } from "./actions";

type Problem = { name: "busy" } | { name: "offline"; token: string };

/** Certo, errado, vencido ou nenhum, o caminho é o mesmo: quem diz o que há para ver é `/consulta`. */
export function OpenPrivateLink() {
  const router = useRouter();
  const [problem, setProblem] = useState<Problem | null>(null);

  const open = useCallback(
    async (token: string) => {
      setProblem(null);
      try {
        const reply = token ? await openLink(token) : null;
        if (reply && "refusal" in reply) return setProblem({ name: "busy" });
        // Sem deixar rastro: "voltar" não pode cair nesta porta já sem o segredo.
        router.replace(paths.appointment);
      } catch {
        setProblem({ name: "offline", token });
      }
    },
    [router],
  );

  if (problem?.name === "busy") return <Busy />;
  if (problem) {
    return (
      <CrashScreen {...(!navigator.onLine && { hint: system.offline })} onRetry={() => void open(problem.token)} />
    );
  }
  return <OpeningLink onToken={open} />;
}
