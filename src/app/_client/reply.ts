/** O que uma Server Action devolve no lugar da exceção que o navegador não saberia ler. */
export type Refusal = "signed_out" | "totp_required" | "too_many_requests" | "invalid_request";
export type Reply<Value> = { value: Value } | { refusal: Refusal };

type Methods<Gateway> = {
  [Name in keyof Gateway]: Gateway[Name] extends (...input: infer Input) => Promise<infer Value>
    ? (...input: Input) => Promise<Reply<Value>>
    : never;
};

type Action = (...input: unknown[]) => Promise<Reply<unknown>>;

/**
 * O mesmo gateway do outro lado da rede: cada método chama a Server Action de mesmo nome, em `_server/patient-actions.ts`
 * ou `_server/staff-actions.ts`. Ação que faltar não compila. `refuse` diz o que cada recusa vira na tela.
 */
export function connectGateway<Gateway extends object>(
  actions: Methods<Gateway>,
  refuse: (refusal: Refusal) => Promise<never>,
): Gateway {
  const connect =
    (action: Action) =>
    async (...input: unknown[]) => {
      const reply = await action(...input);
      return "refusal" in reply ? refuse(reply.refusal) : reply.value;
    };
  const entries = Object.entries(actions) as [string, Action][];
  return Object.assign({}, ...entries.map(([name, action]) => ({ [name]: connect(action) })));
}
