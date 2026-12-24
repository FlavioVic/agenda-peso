/**
 * O pedaço de anotação que ainda não chegou ao servidor fica no aparelho. No que é só dele, sobrevive a fechar o
 * navegador; nos outros, morre com a aba. Sem saber, vale o mais cuidadoso.
 */
const OWN_DEVICE = "agenda-peso:own-device";
const NOTE = "agenda-peso:note:";

export interface NoteStorage {
  read(appointmentId: string): string | null;
  write(appointmentId: string, value: string): void;
  forget(appointmentId: string): void;
}

/** O navegador pode recusar: modo privado, cota cheia, site sem permissão. Perder a rede de segurança não é travar. */
function attempt<T>(work: () => T): T | null {
  try {
    return work();
  } catch {
    return null;
  }
}

/** Entrar chama com o que a pessoa marcou em "Este aparelho é só meu". */
export function setOwnDevice(isOwn: boolean) {
  attempt(() => (isOwn ? localStorage.setItem(OWN_DEVICE, "1") : localStorage.removeItem(OWN_DEVICE)));
}

const place = () => (attempt(() => localStorage.getItem(OWN_DEVICE)) ? localStorage : sessionStorage);

export const noteStorage: NoteStorage = {
  read: (id) => attempt(() => place().getItem(NOTE + id)),
  write: (id, value) => void attempt(() => place().setItem(NOTE + id, value)),
  forget: (id) => void attempt(() => place().removeItem(NOTE + id)),
};

/** A sessão acabou: nada escrito fica no aparelho. */
export function forgetNotes() {
  for (const open of [() => localStorage, () => sessionStorage]) {
    attempt(() => {
      const storage = open();
      for (const key of Object.keys(storage)) if (key.startsWith(NOTE)) storage.removeItem(key);
    });
  }
}
