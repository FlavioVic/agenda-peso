import type { Instant, NoteInput, NoteView, Result, StaffError } from "@/application/contracts";
import type { NoteStorage } from "@/features/staff/shell";

export interface NoteState {
  text: string;
  /** `unsaved`: não chegou ao servidor e está guardado no aparelho. `conflict`: há dois textos, e a pessoa escolhe. */
  status: "saved" | "saving" | "unsaved" | "conflict";
  savedAt: Instant | null;
  /** O texto veio do aparelho: a aba morreu antes de salvar. */
  isRecovered: boolean;
  /** O texto que está no servidor. Só em `conflict`. */
  there: string | null;
}

interface Tools {
  appointmentId: string;
  note: NoteView;
  storage: NoteStorage;
  save: (input: NoteInput) => Promise<Result<{ revision: number }, StaffError<"saveNote">>>;
  /** Busca o que está no servidor agora. */
  load: () => Promise<NoteView | null>;
  now: Instant;
}

/** Quem escreve sem parar também é salvo: conta da primeira letra, e não da última. */
const SAVE_AFTER = 900;
const RETRY_AFTER = [3_000, 8_000, 20_000];

export type NoteKeeper = ReturnType<typeof createNoteKeeper>;

/**
 * Guarda a anotação sozinho. Cada letra vai primeiro para o aparelho, e só sai de lá quando o servidor confirma: matar
 * a aba sem rede não perde nada (D93).
 */
export function createNoteKeeper({ appointmentId, note, storage, save, load, now }: Tools) {
  let { revision } = note;
  let clock = now;
  let isSaving = false;
  let failures = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let state: NoteState = { text: note.text, status: "saved", savedAt: note.savedAt, isRecovered: false, there: null };
  /** O último texto que o servidor confirmou. */
  let confirmed = note.text;
  const listeners = new Set<() => void>();

  const set = (part: Partial<NoteState>) => {
    state = { ...state, ...part };
    listeners.forEach((listener) => listener());
  };
  const keep = () => storage.write(appointmentId, JSON.stringify({ text: state.text, revision }));
  const plan = (delay: number) => {
    timer ??= setTimeout(() => {
      timer = undefined;
      void flush();
    }, delay);
  };

  const settle = (saved: string, at: Instant | null) => {
    failures = 0;
    confirmed = saved;
    if (state.text === saved) {
      storage.forget(appointmentId);
      return set({ status: "saved", savedAt: at, there: null });
    }
    // Escreveu mais enquanto salvava.
    keep();
    plan(SAVE_AFTER);
  };

  /** Alguém escreveu em outro aparelho desde a última vez que este ouviu o servidor. */
  const meetOther = async () => {
    const other = await load();
    if (!other) throw new Error("A consulta sumiu.");
    ({ revision } = other);
    if (other.text === state.text) return settle(other.text, other.savedAt);
    // O número andou, mas o texto de lá é o que já se conhecia: é só gravar por cima.
    if (other.text === confirmed) return plan(0);
    set({ status: "conflict", there: other.text });
  };

  async function flush(): Promise<void> {
    if (isSaving || state.status === "conflict" || state.text === confirmed) return;
    clearTimeout(timer);
    timer = undefined;
    isSaving = true;
    const { text } = state;
    // Tentando de novo, o aviso de que falta salvar fica: piscar "Salvando" a cada volta não diz nada.
    if (failures === 0) set({ status: "saving" });
    try {
      const result = await save({ text, revision });
      if (!result.ok) return await meetOther();
      ({ revision } = result.value);
      settle(text, clock);
    } catch {
      set({ status: "unsaved" });
      plan(RETRY_AFTER[Math.min(failures++, RETRY_AFTER.length - 1)]!);
    } finally {
      isSaving = false;
    }
  }

  const type = (text: string) => {
    set({ text, isRecovered: false });
    keep();
    if (state.status !== "conflict") plan(SAVE_AFTER);
  };

  /** Chamado ao abrir a tela, e não ao criar: no servidor não existe aparelho para ler. */
  const recover = () => {
    const kept = readKept(storage.read(appointmentId));
    if (!kept) return;
    if (kept.text === confirmed) return storage.forget(appointmentId);
    if (kept.revision < revision) return set({ text: kept.text, status: "conflict", there: confirmed });
    set({ text: kept.text, status: "unsaved", isRecovered: true });
    void flush();
  };

  return {
    get: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    type,
    flush,
    recover,
    /** O minuto da tela, para dizer quando salvou. */
    tick: (at: Instant) => void (clock = at),
    /** Chegaram dados novos. Sem nada por salvar aqui, vale o que veio: pode ser de outro aparelho. */
    accept(fresh: NoteView) {
      if (fresh.revision <= revision || state.status !== "saved" || state.text !== confirmed) return;
      ({ revision } = fresh);
      confirmed = fresh.text;
      set({ text: fresh.text, savedAt: fresh.savedAt });
    },
    /** A pessoa escolheu entre os dois textos. */
    choose(text: string) {
      confirmed = state.there ?? confirmed;
      set({ text, status: "saving", there: null });
      if (text === confirmed) return settle(text, state.savedAt);
      keep();
      void flush();
    },
    stop() {
      clearTimeout(timer);
      timer = undefined;
      void flush();
    },
  };
}

function readKept(value: string | null): NoteInput | null {
  if (!value) return null;
  try {
    const { text, revision } = JSON.parse(value) as Partial<NoteInput>;
    return typeof text === "string" && typeof revision === "number" ? { text, revision } : null;
  } catch {
    return null;
  }
}
