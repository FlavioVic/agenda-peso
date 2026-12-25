/** O pedaço de anotação que só existe no aparelho. */
export interface KeptNote {
  text: string;
  /** A revisão do servidor sobre a qual ele foi escrito. */
  revision: number;
  /** Relógio do aparelho, em milissegundos. */
  writtenAt: number;
}

/** O mesmo que uma sessão dura. É dado de saúde fora do servidor: não pode morar no aparelho para sempre. */
const LIFE = 12 * 60 * 60_000;

/** Nulo quando não há nada, quando venceu ou quando não dá para saber de quando é. */
export function readKeptNote(value: string | null): KeptNote | null {
  if (!value) return null;
  try {
    const { text, revision, writtenAt } = JSON.parse(value) as Partial<KeptNote>;
    if (typeof text !== "string" || typeof revision !== "number" || typeof writtenAt !== "number") return null;
    // Data no futuro é relógio que foi acertado depois: também não dá para confiar.
    const age = Date.now() - writtenAt;
    return age >= 0 && age <= LIFE ? { text, revision, writtenAt } : null;
  } catch {
    return null;
  }
}
