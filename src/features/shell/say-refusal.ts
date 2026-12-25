import type { Failure } from "@/domain/result";
import type { Minutes } from "@/domain/scheduling/types";
import { minuteAfter } from "./minute-after";

interface Phrases {
  wrong: string;
  locked: (until: Minutes | null) => string;
}

/** Senha ou código recusado: errado, ou tentativas demais com a hora de voltar. */
export const sayRefusal = ({ wrong, locked }: Phrases, { error, retryAt }: Failure<"wrong" | "locked">) =>
  error === "locked" ? locked(minuteAfter(retryAt)) : wrong;
