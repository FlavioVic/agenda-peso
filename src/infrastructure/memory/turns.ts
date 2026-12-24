export type TakeTurn = <T>(work: () => Promise<T>) => Promise<T>;

/** Um de cada vez, na ordem em que chegaram. Trabalho que falha não segura a fila. */
function createQueue(): TakeTurn {
  let last: Promise<unknown> = Promise.resolve();
  return (work) => {
    const turn = last.then(work);
    last = turn.catch(() => undefined);
    return turn;
  };
}

/** Quando o texto é dividido entre abas, a vez também precisa ser. */
export function createTurns(name: string, sharedBetweenTabs: boolean): TakeTurn {
  const locks = sharedBetweenTabs ? globalThis.navigator?.locks : undefined;
  if (!locks) return createQueue();
  return async (work) => await locks.request(name, work);
}
