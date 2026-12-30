import { vi } from "vitest";

interface Kept {
  value: string;
  attributes: Record<string, unknown>;
}

/** O pedido que o Next entregaria: cookies que entraram, cookies que saíram e cabeçalhos. */
export const request = {
  cookies: new Map<string, Kept>(),
  headers: new Headers(),
  /** O que ficou para depois da resposta. */
  later: [] as (() => Promise<unknown>)[],
};

export function newRequest({
  cookies = {},
  headers = {},
}: { cookies?: Record<string, string>; headers?: HeadersInit } = {}) {
  request.cookies = new Map(Object.entries(cookies).map(([name, value]) => [name, { value, attributes: {} }]));
  request.headers = new Headers(headers);
  request.later = [];
}

vi.mock("next/server", async (original) => ({
  ...(await original<object>()),
  after: (work: () => Promise<unknown>) => void request.later.push(work),
}));

vi.mock("next/headers", () => ({
  headers: async () => request.headers,
  cookies: async () => ({
    get: (name: string) => request.cookies.get(name),
    set: (name: string, value: string, attributes: Record<string, unknown>) =>
      void request.cookies.set(name, { value, attributes }),
  }),
}));
