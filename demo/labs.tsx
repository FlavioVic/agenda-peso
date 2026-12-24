import type { ComponentType, ReactNode } from "react";
import { Link } from "@/features/shell";
import { routes } from "./routes";

/** Cada `demo/<nome>-lab.tsx` com exportação padrão vira `#/lab/<nome>`. Só existe em desenvolvimento. */
const labs = import.meta.glob<{ default: ComponentType }>("./*-lab.tsx");

function LabIndex() {
  const names = Object.keys(labs).map((file) => file.slice("./".length, -"-lab.tsx".length));
  return (
    <main>
      <h1>Laboratórios</h1>
      <ul>
        {names.map((name) => (
          <li key={name}>
            <Link to={`/lab/${name}`}>{name}</Link>
          </li>
        ))}
      </ul>
      <h2>Rotas</h2>
      <ul>
        {routes.map(({ path }) => (
          <li key={path}>
            <a href={`#${path.replace(":id", "a1")}`}>{path}</a>
          </li>
        ))}
      </ul>
    </main>
  );
}

export async function openLab(path: string): Promise<ReactNode> {
  if (path === "/lab") return <LabIndex />;
  const name = path.startsWith("/lab/") && path.slice("/lab/".length);
  const lab = name && (await labs[`./${name}-lab.tsx`]?.());
  return lab ? <lab.default /> : null;
}
