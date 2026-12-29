import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

/** O que o axe consegue ver sozinho. Contraste sobre a foto da mesa ele não mede, e avisa que não mediu. */
export async function hasNoBarrier(page: Page) {
  // O Next manda o título por último, depois da página já desenhada.
  await expect(page).toHaveTitle(/./);
  // Texto no meio da entrada ainda está meio transparente, e o axe mediria isso como falta de contraste.
  await page.evaluate(async () => {
    await new Promise((next) => requestAnimationFrame(next));
    // A que não tem fim fica de fora, e a que anda com a rolagem também: ela não acaba sozinha.
    const arriving = document
      .getAnimations()
      .filter(
        ({ effect, timeline }) => timeline === document.timeline && effect?.getComputedTiming().endTime !== Infinity,
      );
    await Promise.allSettled(arriving.map(({ finished }) => finished));
  });
  // O axe traz a própria cópia dos tipos do Playwright, de outra versão.
  const { violations } = await new AxeBuilder({ page } as never).analyze();
  const found = violations.map(({ id, nodes }) => `${id}: ${nodes.map(({ html }) => html).join(" ")}`);
  // Uma tela com barreira não esconde a da seguinte.
  expect.soft(found, `barreiras em ${page.url()}`).toEqual([]);
}
