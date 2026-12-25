"use client";

import { useEffect, useEffectEvent, useSyncExternalStore } from "react";
import { useNavigation } from "@/features/shell";

const AWAY = 60_000;

function subscribe(listener: () => void) {
  window.addEventListener("online", listener);
  window.addEventListener("offline", listener);
  return () => {
    window.removeEventListener("online", listener);
    window.removeEventListener("offline", listener);
  };
}

/**
 * O link fica aberto no celular por dias, e nesse meio tempo o consultório pode ter mexido na consulta. Quem volta à
 * página, ou à internet, vê a de agora; sem internet, a última que abriu.
 */
export function useFresh(): { isOnline: boolean } {
  const { refresh } = useNavigation();
  const isOnline = useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  );
  const again = useEffectEvent(() => navigator.onLine && refresh());

  useEffect(() => {
    let leftAt = Infinity;
    const onVisibility = () => {
      if (document.hidden) leftAt = performance.now();
      else if (performance.now() - leftAt > AWAY) again();
    };
    const onOnline = () => again();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("online", onOnline);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("online", onOnline);
    };
  }, []);

  return { isOnline };
}
