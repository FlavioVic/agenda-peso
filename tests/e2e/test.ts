import { test as base } from "@playwright/test";

/** Cada teste vem de um endereço próprio: juntos, eles passariam do limite de tentativas de entrada. */
export const test = base.extend<{ ownAddress: void }>({
  ownAddress: [
    async ({ context }, run, info) => {
      await context.setExtraHTTPHeaders({ "X-Forwarded-For": info.testId });
      await run();
    },
    { auto: true },
  ],
});
