"use client";

import { useState } from "react";
import { connector } from "@/content/connector";
import { system } from "@/content/system";
import { Button } from "@/features/ui";
import { copy } from "@/features/ui/copy";
import styles from "./settings.module.css";

const words = connector.settings;

/** O endereço que se cola num assistente de IA. O que já está ligado aparece em "Aparelhos conectados". */
export function Assistant({ url }: { url: string }) {
  const [status, setStatus] = useState<string | null>(null);
  return (
    <div className={styles.topic}>
      <h3 className={styles.name}>{words.heading}</h3>
      <p>{words.explain}</p>
      <code className={styles.key}>{url}</code>
      <Button look="quiet" onClick={async () => setStatus((await copy(url)) ? words.copied : system.copyByHand)}>
        {words.copy}
      </Button>
      <p role="status" className={styles.soft}>
        {status}
      </p>
    </div>
  );
}
