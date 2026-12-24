"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useTransition, type ReactNode } from "react";
import { NavigationProvider, type Navigation } from "@/features/shell";
import { Connection } from "@/features/system";

/** A navegação das telas, feita pelo Next. A tela atual fica no lugar até a próxima chegar inteira. */
export function AppNavigation({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const query = useSearchParams().toString();
  const [isOpening, startOpening] = useTransition();
  const goWhenOnline = useOnlineGate();
  const navigation = useMemo<Navigation>(
    () => ({
      path: query ? `${pathname}?${query}` : pathname,
      href: (to) => to,
      push: (to) => goWhenOnline(() => startOpening(() => router.push(to))),
      replace: (to) => goWhenOnline(() => startOpening(() => router.replace(to))),
      back: () => router.back(),
      refresh: () => startOpening(() => router.refresh()),
      prefetch: (to) => router.prefetch(to),
    }),
    [router, pathname, query, goWhenOnline],
  );
  return (
    <NavigationProvider navigation={navigation}>
      <Connection isOpening={isOpening} />
      {children}
    </NavigationProvider>
  );
}

/** Sem rede o Next troca a página pela tela de erro do navegador, e o que estava na tela se perde. O último pedido espera. */
function useOnlineGate() {
  const waiting = useRef<(() => void) | null>(null);
  useEffect(() => {
    const leave = () => {
      const go = waiting.current;
      waiting.current = null;
      go?.();
    };
    window.addEventListener("online", leave);
    return () => window.removeEventListener("online", leave);
  }, []);
  return useCallback((go: () => void) => {
    if (navigator.onLine) go();
    else waiting.current = go;
  }, []);
}
