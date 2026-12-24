import { useEffect, useState, type ReactNode } from "react";
import { openLab } from "./labs";
import { NotFound } from "./plain-views";
import { matchRoute } from "./routes";

async function open(path: string): Promise<ReactNode> {
  const lab = import.meta.env.DEV && (await openLab(path));
  if (lab) return lab;
  const match = matchRoute(path);
  return (await match?.route.open(match.id)) ?? <NotFound />;
}

/** Mantém a tela atual até a próxima ter tudo o que precisa para a primeira pintura. */
export function RouteView({ path, visit }: { path: string; visit: number }) {
  const [view, setView] = useState<ReactNode>(null);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    let current = true;
    open(path).then(
      (next) => current && setView(next),
      (reason: Error) => current && setError(reason),
    );
    return () => {
      current = false;
    };
  }, [path, visit]);

  // Um erro ao carregar é defeito: sobe para aparecer no console em vez de deixar a tela parada.
  if (error) throw error;
  return view;
}
