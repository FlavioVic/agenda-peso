"use client";

import { useId } from "react";
import type { ScreenProps } from "@/application/contracts";
import { welcome as words } from "@/content/welcome";
import { slotAt } from "@/domain/scheduling/time";
import { paths, type Path, useNow } from "@/features/shell";
import { Stage } from "@/features/stage";
import { ButtonLink, Screen } from "@/features/ui";
import styles from "./welcome.module.css";

/** A porta do site. Quem chega escolhe de que lado está, e ninguém precisa decorar outro endereço. */
export function WelcomeScreen({ initial: { hasAppointment } }: ScreenProps<"WelcomeScreen">) {
  const table = { scene: "booking", minutes: slotAt(useNow()).start } as const;
  return (
    <Stage state={table} next={{ scene: "sign-in", minutes: 420 }}>
      <Screen id="welcome" title={words.title}>
        <div className={styles.doors}>
          {hasAppointment ? (
            <>
              <Door look="main" to={paths.appointment} {...words.mine} />
              <ButtonLink look="quiet" to={paths.booking}>
                {words.another}
              </ButtonLink>
            </>
          ) : (
            <Door look="main" to={paths.booking} {...words.patient} />
          )}
          <Door look="hollow" to={paths.signIn} {...words.staff} />
        </div>
      </Screen>
    </Stage>
  );
}

interface DoorProps {
  look: "main" | "hollow";
  to: Path;
  enter: string;
  hint: string;
}

function Door({ look, to, enter, hint }: DoorProps) {
  const id = useId();
  return (
    <div>
      <ButtonLink wide look={look} to={to} aria-describedby={id}>
        {enter}
      </ButtonLink>
      <p id={id} className={styles.hint}>
        {hint}
      </p>
    </div>
  );
}
