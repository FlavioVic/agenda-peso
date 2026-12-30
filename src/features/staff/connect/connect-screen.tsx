"use client";

import type { ScreenProps } from "@/application/contracts";
import { connector as words } from "@/content/connector";
import { paths, useGateway, useNavigation } from "@/features/shell";
import { Page, useAction } from "@/features/staff/shell";
import { Button } from "@/features/ui";
import styles from "./connect.module.css";

/** Um assistente de IA pede para usar a agenda. O endereço para onde a resposta vai aparece antes do botão. */
export function ConnectScreen({ initial }: ScreenProps<"ConnectScreen">) {
  const gateway = useGateway("staff");
  const navigation = useNavigation();
  const { run, isWorking, problem, setProblem } = useAction();

  if (!initial) {
    return (
      <Page id="connect-unknown" title={words.unknown.title} hint={words.unknown.hint}>
        <Button look="text" onClick={() => navigation.replace(paths.today)}>
          {words.unknown.back}
        </Button>
      </Page>
    );
  }
  const { request, view } = initial;

  const accept = async () => {
    const result = await run(() => gateway.allowConnector(request));
    if (!result) return;
    if (result.ok) window.location.assign(result.value.redirectTo);
    else setProblem(words.errors[result.error]);
  };

  return (
    <Page id="connect" title={words.title} hint={words.asks(view.name)}>
      <div className={styles.request}>
        <div>
          <p className={styles.host}>{words.goesTo(view.host)}</p>
          <p>{words.onlyIfYou}</p>
        </div>
        <section aria-labelledby="connector-can">
          <h2 id="connector-can" className={styles.heading}>
            {words.can}
          </h2>
          <ul className={styles.allowed}>
            {words.allowed.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          <p className={styles.soft}>{words.cannot}</p>
        </section>
        <div>
          <Button wide waiting={isWorking ? words.accepting : null} onClick={() => void accept()}>
            {words.accept}
          </Button>
          <Button look="text" disabled={isWorking} onClick={() => navigation.replace(paths.today)}>
            {words.decline}
          </Button>
        </div>
        {problem && (
          <p role="alert" className={styles.problem}>
            {problem}
          </p>
        )}
      </div>
    </Page>
  );
}
