import { expect, type Page, test } from "@playwright/test";

/** A letra do sistema no dobro do tamanho, como quem enxerga pouco deixa no celular. */
export async function doublesTheLetter(page: Page) {
  const engine = page.context().browser()?.browserType().name();
  test.skip(engine !== "chromium", "Só o Chromium deixa o teste mexer na letra do sistema.");
  const browser = await page.context().newCDPSession(page);
  await browser.send("Page.setFontSizes", { fontSizes: { standard: 32 } });
}

/** Nada sai pela beira da tela, e nenhuma palavra que se toca encosta na vizinha da mesma linha. */
export async function fits(page: Page) {
  const wrong = await page.evaluate(() => {
    const { clientWidth, scrollWidth } = document.documentElement;
    const seen = [...document.querySelectorAll<HTMLElement>("[data-thread], button, a, h1, h2, p, label")]
      .filter((element) => !element.closest("[inert]") && element.checkVisibility({ visibilityProperty: true }))
      // Faixa que corre de lado, como a dos dias, sai da tela de propósito. Escondido só da vista tem 1 px.
      .filter((element) => element.offsetWidth > 1 && !insideStrip(element))
      .map((element) => ({ element, box: element.getBoundingClientRect() }));
    const nameOf = ({ element }: { element: HTMLElement }) => element.textContent.trim() || element.tagName;
    const outside = seen.filter(({ box }) => box.right > clientWidth + 1 || box.left < -1).map(nameOf);
    const words = seen.filter(({ element }) => element.matches("[data-thread]"));
    const touching = words.flatMap((one) =>
      words
        .filter(({ box }) => box.left > one.box.left && Math.abs(box.bottom - one.box.bottom) < 4)
        .filter(({ box }) => box.left < one.box.right + 3)
        .map((other) => `${nameOf(one)} encosta em ${nameOf(other)}`),
    );
    const narrow = [...document.querySelectorAll<HTMLInputElement>("input:not([type=radio], [type=checkbox])")]
      .filter((field) => !field.closest("[inert]") && field.checkVisibility({ visibilityProperty: true }))
      .filter((field) => field.offsetWidth < 44)
      .map((field) => `campo de ${field.offsetWidth} px`);
    return [...(scrollWidth > clientWidth ? ["a página corre de lado"] : []), ...outside, ...touching, ...narrow];

    function insideStrip(element: HTMLElement) {
      for (let around = element.parentElement; around; around = around.parentElement)
        if (/auto|scroll/.test(getComputedStyle(around).overflowX) && around !== document.documentElement) return true;
      return false;
    }
  });
  expect.soft(wrong, `não coube em ${page.url()}`).toEqual([]);
}
