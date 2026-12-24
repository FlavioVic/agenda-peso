import { useEffect, useState, type ReactNode } from "react";
import { TooManyRequests } from "@/application/shared/request";
import { system } from "@/content/system";
import { useNavigation } from "@/features/shell";
import { CrashScreen, NotFoundScreen } from "@/features/system";
import { practice } from "./gateways";
import { openLab } from "./labs";
import { matchRoute } from "./routes";

async function open(path: string): Promise<ReactNode> {
  const lab = import.meta.env.DEV && (await openLab(path));
  if (lab) return lab;
  await practice.ready();
  const match = matchRoute(path);
  return (await match?.route.open(match.id)) ?? <NotFoundScreen />;
}

/** Mantém a tela atual até a próxima ter tudo o que precisa para a primeira pintura. */
export function RouteView({ path, visit }: { path: string; visit: number }) {
  const { refresh } = useNavigation();
  const [view, setView] = useState<ReactNode>(null);

  useEffect(() => {
    let current = true;
    open(path).then(
      (next) => current && setView(next),
      (error: unknown) => {
        if (!current) return;
        const isBusy = error instanceof TooManyRequests;
        // Defeito aparece no console, com a pilha, e não só na tela.
        if (!isBusy) reportError(error);
        setView(<CrashScreen {...(isBusy && { hint: system.tooManyRequests })} onRetry={refresh} />);
      },
    );
    return () => {
      current = false;
    };
  }, [path, visit, refresh]);

  return view;
}
