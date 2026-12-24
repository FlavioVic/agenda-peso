/** Um lugar que guarda um texto. É tudo o que a memória precisa saber sobre persistência. */
export interface TextSlot {
  read(): string | null;
  write(text: string): void;
  clear(): void;
}

export type KeyValueStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** Usa o depósito enquanto ele aceita. Cheio ou bloqueado, segue na memória, sem parar quem está usando. */
export function createTextSlot(key: string, storage: KeyValueStorage | null): TextSlot {
  let kept: string | null = null;
  let stored = storage;

  const attempt = <T>(action: (storage: KeyValueStorage) => T): T | undefined => {
    if (!stored) return undefined;
    try {
      return action(stored);
    } catch {
      stored = null;
      return undefined;
    }
  };

  return {
    // Lê o depósito toda vez: outra aba pode ter gravado.
    read: () => attempt((storage) => storage.getItem(key)) ?? (stored ? null : kept),
    write(text) {
      kept = text;
      attempt((storage) => storage.setItem(key, text));
    },
    clear() {
      kept = null;
      attempt((storage) => storage.removeItem(key));
    },
  };
}

/** Nulo onde o navegador bloqueia: janela isolada, dados de site desligados, ou fora do navegador. */
export function browserStorage(): KeyValueStorage | null {
  try {
    const { localStorage: storage } = window;
    const probe = "agenda-peso:probe";
    storage.setItem(probe, probe);
    storage.removeItem(probe);
    return storage;
  } catch {
    return null;
  }
}
