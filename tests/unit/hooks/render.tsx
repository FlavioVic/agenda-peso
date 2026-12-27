import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, vi } from "vitest";
import type { PatientGateway, StaffGateway } from "@/application/contracts";
import { ClockProvider, GatewayProvider, type Gateways, NavigationProvider, type Path } from "@/features/shell";

/** Terça, 12 de janeiro de 2027, 9h10 no consultório. */
export const NOW = "2027-01-12T12:10:00.000Z";

vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
window.matchMedia ??= () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) as never;
Element.prototype.scrollIntoView ??= () => {};
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
globalThis.IntersectionObserver ??= class {
  observe() {}
  disconnect() {}
} as never;

const open: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const close of open.splice(0)) await close();
  document.body.replaceChildren();
});

/** A tela viva, com efeitos e toques. Só o gateway é de mentira, ou o de verdade com a rede no meio. */
export const mount = (staff: Partial<StaffGateway>, screen: ReactNode) => mountFor({ staff }, screen);

export async function mountFor(
  gateways: { staff?: Partial<StaffGateway>; patient?: Partial<PatientGateway> },
  screen: ReactNode,
) {
  const refresh = vi.fn();
  const nothing = () => {};
  const navigation = { path: "/painel" as Path, href: (to: Path) => to, push: nothing, replace: nothing };
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const paint = (node: ReactNode) =>
    act(async () =>
      root.render(
        <ClockProvider initial={NOW} read={() => Date.parse(NOW)}>
          <GatewayProvider gateways={gateways as Gateways}>
            <NavigationProvider navigation={{ ...navigation, back: nothing, refresh, prefetch: nothing }}>
              {node}
            </NavigationProvider>
          </GatewayProvider>
        </ClockProvider>,
      ),
    );
  open.push(() => act(async () => root.unmount()));
  await paint(screen);
  const button = (name: RegExp) => {
    const found = [...host.querySelectorAll("button")].find(({ textContent }) => name.test(textContent ?? ""));
    if (!found) throw new Error(`Nenhum botão ${name} em: ${host.textContent}`);
    return found;
  };
  return {
    host,
    paint,
    refresh,
    text: () => (host.textContent ?? "").replaceAll("\u00a0", " "),
    press: async (name: RegExp) => {
      await act(async () => button(name).click());
      await settle();
    },
    type: (field: HTMLInputElement, value: string) =>
      act(async () => {
        // O React só percebe a mudança que passa pelo campo do navegador.
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, value);
        field.dispatchEvent(new Event("input", { bubbles: true }));
      }),
  };
}

/** Usa um hook sozinho e devolve sempre o que ele diz agora. */
export const mountHook = <Input, Output>(staff: Partial<StaffGateway>, hook: (input: Input) => Output, input: Input) =>
  mountHookFor({ staff }, hook, input);

export async function mountHookFor<Input, Output>(
  gateways: Parameters<typeof mountFor>[0],
  hook: (input: Input) => Output,
  input: Input,
) {
  const seen: { now?: Output } = {};
  function Host({ value }: { value: Input }) {
    seen.now = hook(value);
    return null;
  }
  const { paint, refresh } = await mountFor(gateways, <Host value={input} />);
  return { now: () => seen.now!, refresh, give: (value: Input) => paint(<Host value={value} />) };
}

export const settle = (milliseconds = 0) => act(() => new Promise<void>((done) => setTimeout(done, milliseconds)));

/** Quem pede espera até `open`: dá tempo de tocar de novo com o primeiro pedido no caminho. */
export function gate() {
  const waiting: { open?: () => void } = {};
  const opened = new Promise<void>((open) => (waiting.open = open));
  return { opened, open: () => waiting.open!() };
}

/** O servidor faz o que foi pedido, e a resposta se perde no caminho, tantas vezes. */
export function losingAnswer<Input extends unknown[], Output>(method: (...input: Input) => Promise<Output>, times = 1) {
  let left = times;
  return async (...input: Input): Promise<Output> => {
    const answer = await method(...input);
    if (left-- > 0) throw new TypeError("Failed to fetch");
    return answer;
  };
}
