import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import type { Navigation, Path } from "@/features/shell";

/** `#painel` vale o mesmo que `#/painel`: há lugar que só deixa passar um nome simples depois do `#`. */
export const currentPath = () => window.location.hash.replace(/^#?\/?/, "/") as Path;

/** Troca de endereço sem deixar rastro. A promessa fica aberta, e a tela que esperava por ela não pisca no caminho. */
export function leaveTo(path: Path): Promise<never> {
  window.location.replace(`#${path}`);
  return new Promise(() => {});
}

function subscribe(listener: () => void) {
  window.addEventListener("hashchange", listener);
  return () => window.removeEventListener("hashchange", listener);
}

/** `visit` muda a cada `refresh`, para a rota buscar os dados de novo sem trocar de endereço. */
export function useHashNavigation(): { navigation: Navigation; visit: number } {
  const path = useSyncExternalStore(subscribe, currentPath);
  const [visit, setVisit] = useState(0);
  const refresh = useCallback(() => setVisit((count) => count + 1), []);
  const navigation = useMemo<Navigation>(() => {
    const href = (to: Path) => `#${to}`;
    return {
      path,
      href,
      push: (to) => window.location.assign(href(to)),
      replace: (to) => window.location.replace(href(to)),
      back: () => window.history.back(),
      refresh,
      prefetch: () => {},
    };
  }, [path, refresh]);
  return { navigation, visit };
}
