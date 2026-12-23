import type { Answers } from "@/domain/intake/types";

/**
 * O rascunho fica em sessionStorage: sobrevive a uma recarga, mas some ao fechar a aba.
 * São dados de saúde, e o aparelho pode ser compartilhado.
 */
const keyFor = (appointmentId: string) => `anamnese:${appointmentId}`;

export function loadDraft(appointmentId: string): Answers | null {
  try {
    const parsed: unknown = JSON.parse(sessionStorage.getItem(keyFor(appointmentId)) ?? "null");
    return parsed && typeof parsed === "object" ? (parsed as Answers) : null;
  } catch {
    return null;
  }
}

export function saveDraft(appointmentId: string, answers: Answers) {
  try {
    sessionStorage.setItem(keyFor(appointmentId), JSON.stringify(answers));
  } catch {
    // Sem armazenamento (modo restrito), o formulário continua funcionando em memória.
  }
}

export function clearDraft(appointmentId: string) {
  try {
    sessionStorage.removeItem(keyFor(appointmentId));
  } catch {
    // Nada a limpar.
  }
}
