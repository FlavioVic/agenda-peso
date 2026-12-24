import { useEffect } from "react";
import { Link, useNavigation, type Path } from "@/features/shell";

interface PendingScreenProps {
  name: string;
  folder: string;
  initial: unknown;
}

export function PendingScreen({ name, folder, initial }: PendingScreenProps) {
  return (
    <main>
      <h1>{name}</h1>
      <p>
        Falta exportar <code>{name}</code> em <code>src/features/{folder}/index.ts</code>. Ela vai receber:
      </p>
      <pre>{JSON.stringify(initial, null, 2)}</pre>
    </main>
  );
}

export function NotFound() {
  return (
    <main>
      <h1>Página não encontrada</h1>
      <Link to="/">Marcar consulta</Link>
    </main>
  );
}

export function FileLink({ href, name }: { href: string; name: string }) {
  return (
    <main>
      <a href={href} download={name}>
        {name}
      </a>
    </main>
  );
}

export function Redirect({ to }: { to: Path }) {
  const navigation = useNavigation();
  useEffect(() => navigation.replace(to), [navigation, to]);
  return null;
}
