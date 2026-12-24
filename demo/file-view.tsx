import { useCallback, useEffect, useRef, useState } from "react";
import { system } from "@/content/system";
import { useNavigation } from "@/features/shell";
import { Button, Notice, Screen } from "@/features/ui";
import { problemText } from "./file-problem";
import { save } from "./files";

interface FileViewProps {
  title: string;
  load: () => Promise<File | null>;
}

/** O endereço de um arquivo aberto direto, sem uma tela por baixo. */
export function FileView({ title, load }: FileViewProps) {
  const { back } = useNavigation();
  const [outcome, setOutcome] = useState<Awaited<ReturnType<typeof save>> | null>(null);
  const hasStarted = useRef(false);

  const start = useCallback(async () => {
    setOutcome(null);
    setOutcome(await save(load));
  }, [load]);

  useEffect(() => {
    if (hasStarted.current) return;
    hasStarted.current = true;
    void start();
  }, [start]);

  return (
    <Screen
      id="file"
      title={title}
      back={
        <Button look="text" onClick={back}>
          Voltar
        </Button>
      }
      action={
        outcome !== "missing" && (
          <Button waiting={outcome === null ? system.working : null} onClick={() => void start()}>
            {outcome === "failed" ? system.retry : "Baixar de novo"}
          </Button>
        )
      }
    >
      {outcome && outcome !== "saved" && <Notice tone="alert">{problemText[outcome]}</Notice>}
    </Screen>
  );
}
