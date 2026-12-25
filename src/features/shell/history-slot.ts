/**
 * Um valor nosso na entrada atual do histórico. O roteador guarda o que é dele no mesmo lugar: o nosso entra ao lado,
 * com o próprio nome.
 */
export const historySlot = <Value>(name: string) => ({
  read: (state: unknown = window.history.state) => (state as Record<string, Value | undefined> | null)?.[name],
  write(value: Value, how: "pushState" | "replaceState" = "replaceState") {
    window.history[how]({ ...(window.history.state as object | null), [name]: value }, "");
  },
});
