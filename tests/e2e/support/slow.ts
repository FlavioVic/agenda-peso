import type { Page } from "@playwright/test";

/** Internet lenta: a página aparece escrita, e o programa dela só chega quando a história chamar o que isto devolve. */
export async function holdsProgram(page: Page) {
  let arrive = () => {};
  const slow = new Promise<void>((done) => (arrive = done));
  await page.route(/_next\/static\/.*\.js/, async (route) => {
    await slow;
    await route.continue();
  });
  return arrive;
}

/** O programa chegou e a página já responde a toques. */
export async function wokeUp(page: Page) {
  await page.waitForLoadState("networkidle");
  await page.waitForFunction(() =>
    Object.keys(document.querySelector("input") ?? {}).some((key) => key.startsWith("__reactProps")),
  );
}
