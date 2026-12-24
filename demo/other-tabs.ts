import type { MemoryState } from "@/infrastructure/memory/state";
import { LABEL_KEY } from "./practice";

const DATA_KEY = "agenda-peso:data";

/**
 * O que as telas mostram. Ler também grava (a trilha e a sessão), e contar isso como mudança faria duas abas se
 * acordarem sem parar.
 */
function shown(text: string | null): string {
  const { audit: _audit, sessions: _sessions, ...facts }: Partial<MemoryState> = JSON.parse(text ?? "{}");
  return JSON.stringify(facts);
}

/** Avisa quando outra aba muda o consultório. Se ela recomeçou, só quando o novo estiver pronto. */
export function watchOtherTabs(listener: () => void): () => void {
  let isRestarting = false;
  const onStorage = ({ key, oldValue, newValue }: StorageEvent) => {
    if (key === LABEL_KEY) {
      isRestarting = false;
      listener();
    } else if (key === DATA_KEY && newValue === null) {
      isRestarting = true;
    } else if (key === DATA_KEY && !isRestarting && shown(oldValue) !== shown(newValue)) {
      listener();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => window.removeEventListener("storage", onStorage);
}
