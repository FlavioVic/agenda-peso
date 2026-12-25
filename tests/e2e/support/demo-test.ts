import { expect, test as base } from "@playwright/test";
import { START } from "./moment";

/** A pasta estática na mesma segunda-feira, e sem deixar nenhum pedido sair dela. */
export const demo = base.extend({
  context: async ({ context, baseURL }, provide) => {
    await context.clock.install({ time: START });
    const strays: string[] = [];
    context.on("request", (request) => {
      const isHome = request.url().startsWith(baseURL!) || /^(data|blob):/.test(request.url());
      if (!isHome) strays.push(request.url());
    });
    const crashes: string[] = [];
    context.on("weberror", (crash) => crashes.push(String(crash.error())));
    await provide(context);
    expect(strays, "pedidos para fora da pasta").toEqual([]);
    expect(crashes, "erro que ninguém tratou no navegador").toEqual([]);
  },
});

export { expect };
