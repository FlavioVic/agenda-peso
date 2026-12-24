"use client";

import { system } from "@/content/system";
import { Button, Title } from "@/features/ui";
import "@/features/ui/base.css";
import styles from "./global-error.module.css";

/** Quando nem o layout abriu. Sem navegação e sem palco, que moram nele. */
export default function GlobalError({ retry }: { retry: () => void }) {
  return (
    <html lang="pt-BR">
      <body>
        <title>{system.crash.title}</title>
        <main className={styles.screen}>
          <Title screenId="crash" hint={system.crash.hint}>
            {system.crash.title}
          </Title>
          <Button onClick={retry}>{system.retry}</Button>
        </main>
      </body>
    </html>
  );
}
