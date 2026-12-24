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
