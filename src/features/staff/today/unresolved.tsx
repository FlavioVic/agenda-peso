"use client";

import { useState } from "react";
import type { Day, StaffAppointment } from "@/application/contracts";
import { capitalize, clock, datedSlot } from "@/content/format";
import { today as words } from "@/content/today";
import { visit as visitWords } from "@/content/visit";
import { compareSlots } from "@/domain/scheduling/time";
import { Link, paths, useGateway, useNavigation } from "@/features/shell";
import { useAction } from "@/features/staff/shell";
import { Button } from "@/features/ui";
import styles from "./lists.module.css";

type Outcome = "completed" | "no_show";
/** Nulo: foi desfeito, e a linha continua no lugar enquanto os dados novos não chegam. */
interface Answered {
  appointment: StaffAppointment;
  outcome: Outcome | null;
}

/** O que já terminou e ninguém disse como foi. O respondido fica à vista, com "Desfazer", até a tela fechar. */
export function Unresolved({ appointments, today }: { appointments: StaffAppointment[]; today: Day }) {
  const gateway = useGateway("staff");
  const navigation = useNavigation();
  const { run, isWorking, problem, setProblem } = useAction();
  const [answered, setAnswered] = useState<Answered[]>([]);

  const outcomeOf = (id: string) => answered.find(({ appointment }) => appointment.id === id)?.outcome ?? null;
  const all = [
    ...answered.map(({ appointment }) => appointment),
    ...appointments.filter(({ id }) => !answered.some(({ appointment }) => appointment.id === id)),
  ].sort(compareSlots);
  const open = all.filter(({ id }) => outcomeOf(id) === null);
  if (all.length === 0) return null;

  const settle = (chosen: StaffAppointment[], outcome: Outcome | null) =>
    run(async () => {
      for (const appointment of chosen) {
        const result = await gateway.setStatus(appointment.id, outcome ?? "confirmed");
        if (!result.ok) {
          setProblem(visitWords.outcome.errors[result.error]);
          break;
        }
        const others = (before: Answered[]) => before.filter((item) => item.appointment.id !== appointment.id);
        setAnswered((before) => [...others(before), { appointment, outcome }]);
      }
      navigation.refresh();
    });

  return (
    <section className={styles.block} data-place="side" aria-labelledby="who-came">
      <h2 id="who-came" className={styles.heading}>
        {words.unresolved.heading}
      </h2>
      <ul className={styles.list}>
        {all.map((appointment) => {
          const { id, patient, day, start } = appointment;
          const outcome = outcomeOf(id);
          return (
            <li key={id} className={styles.item}>
              <Link to={paths.visit(id)} className={styles.person}>
                <span className={styles.name}>{patient.name}</span>
                <span className={styles.when}>{day === today ? clock(start) : capitalize(datedSlot(appointment))}</span>
              </Link>
              <div className={styles.answers} role="group" aria-label={patient.name}>
                {outcome ? (
                  <>
                    <b>{outcome === "completed" ? words.unresolved.came : words.unresolved.missed}</b>
                    <Button look="text" disabled={isWorking} onClick={() => void settle([appointment], null)}>
                      {words.unresolved.undo}
                    </Button>
                  </>
                ) : (
                  <>
                    <Button look="quiet" disabled={isWorking} onClick={() => void settle([appointment], "completed")}>
                      {words.unresolved.came}
                    </Button>
                    <Button look="quiet" disabled={isWorking} onClick={() => void settle([appointment], "no_show")}>
                      {words.unresolved.missed}
                    </Button>
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {open.length > 1 && (
        <Button look="quiet" disabled={isWorking} onClick={() => void settle(open, "completed")}>
          {words.unresolved.restCame}
        </Button>
      )}
      <p role="status" className={styles.problem}>
        {problem}
      </p>
    </section>
  );
}
