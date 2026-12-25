import { readKeptNote } from "./kept-note";

/**
 * O pedaço de anotação que ainda não chegou ao servidor fica no aparelho, por no máximo 12 horas. No que é só dele,
 * sobrevive a fechar o navegador; nos outros, morre com a aba. Sem saber, vale o mais cuidadoso.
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
/** Os dois lugares: quem entra de novo pode responder outra coisa, e o que já estava guardado não muda de lugar. */
const everywhere = <T>(work: (storage: Storage) => T) =>
  [() => localStorage, () => sessionStorage].map((open) => attempt(() => work(open())));

export const noteStorage: NoteStorage = {
  read: (id) => everywhere((storage) => storage.getItem(NOTE + id)).find((value) => value !== null) ?? null,
  write: (id, value) => void attempt(() => place().setItem(NOTE + id, value)),
  forget: (id) => void everywhere((storage) => storage.removeItem(NOTE + id)),
};

/** Evento da janela: quem tem anotação aberta tenta salvar já, sem esperar a próxima volta. */
export const SAVE_NOW = "agenda-peso:save-now";

const notesIn = (storage: Storage) => Object.keys(storage).filter((key) => key.startsWith(NOTE));

/** Algum pedaço de anotação só existe neste aparelho. */
export const hasNotes = () => everywhere(notesIn).some((keys) => keys !== null && keys.length > 0);

/** Ao abrir Entrar ou o painel: anotação vencida sai mesmo que ninguém volte a abrir a consulta dela. */
export function forgetOldNotes() {
  everywhere((storage) =>
    notesIn(storage)
      .filter((key) => readKeptNote(storage.getItem(key)) === null)
      .forEach((key) => storage.removeItem(key)),
  );
}

/** Só para quem sai de propósito. Sessão que venceu guarda o texto: ele volta a aparecer quando a pessoa entra. */
export function forgetNotes() {
  everywhere((storage) => notesIn(storage).forEach((key) => storage.removeItem(key)));
}
