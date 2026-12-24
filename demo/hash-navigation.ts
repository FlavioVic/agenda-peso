import { useMemo, useState, useSyncExternalStore } from "react";
import type { Navigation, Path } from "@/features/shell";

const currentPath = () => window.location.hash.slice(1) || "/";

function subscribe(listener: () => void) {
  window.addEventListener("hashchange", listener);
  return () => window.removeEventListener("hashchange", listener);
}

/** `visit` muda a cada `refresh`, para a rota buscar os dados de novo sem trocar de endereço. */
export function useHashNavigation(): { navigation: Navigation; visit: number } {
  const path = useSyncExternalStore(subscribe, currentPath);
  const [visit, setVisit] = useState(0);
  const navigation = useMemo<Navigation>(() => {
    const href = (to: Path) => `#${to}`;
    return {
      path,
      href,
      push: (to) => window.location.assign(href(to)),
      replace: (to) => window.location.replace(href(to)),
      back: () => window.history.back(),
      refresh: () => setVisit((count) => count + 1),
      prefetch: () => {},
    };
  }, [path]);
  return { navigation, visit };
}
