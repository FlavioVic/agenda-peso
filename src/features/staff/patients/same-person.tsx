"use client";

import type { PatientView } from "@/application/contracts";
import { patient as words } from "@/content/patients";
import { system } from "@/content/system";
import { Link, paths, useGateway, useNavigation } from "@/features/shell";
import { useAction } from "@/features/staff/shell";
import { Button, Confirm, Problem } from "@/features/ui";
import styles from "./same-person.module.css";

/** Outra ficha com o mesmo WhatsApp: pode ser a filha, ou a mesma pessoa que escreveu o nome de outro jeito. */
export function SamePhone({ patient: { id, name, samePhone } }: { patient: PatientView }) {
  if (samePhone.length === 0) return null;
  return (
    <ul className={styles.others}>
      {samePhone.map((other) => (
        <li key={other.id}>
          <Link to={paths.patient(other.id)} className={styles.link}>
            {words.samePhone(other.name)}
          </Link>
          <Join from={other} into={{ id, name }} />
        </li>
      ))}
    </ul>
  );
}

function Join({ from, into }: Record<"from" | "into", { id: string; name: string }>) {
  const gateway = useGateway("staff");
  const navigation = useNavigation();
  const { run, isWorking, problem, setProblem } = useAction();
  const join = () =>
    run(async () => {
      const result = await gateway.joinPatients(into.id, from.id);
      if (!result.ok) return setProblem(words.join.errors[result.error]);
      navigation.refresh();
    });
  return (
    <Confirm
      look="text"
      open={words.join.open}
      question={words.join.question(from.name)}
      detail={words.join.detail}
      confirm={words.join.confirm}
      keep={words.join.keep}
      waiting={isWorking ? system.working : null}
      problem={problem}
      onConfirm={() => void join()}
    />
  );
}

/** As que já foram juntadas. Erro aqui é de gente, e por isso tem volta. */
export function Joined({ patient: { id, joined } }: { patient: PatientView }) {
  const gateway = useGateway("staff");
  const navigation = useNavigation();
  const { run, isWorking, problem, setProblem } = useAction();
  if (joined.length === 0) return null;
  const separate = (joinedId: string) =>
    run(async () => {
      const result = await gateway.separatePatient(id, joinedId);
      if (!result.ok) return setProblem(words.join.errors[result.error]);
      navigation.refresh();
    });
  return (
    <>
      <ul className={styles.joined}>
        {joined.map((other) => (
          <li key={other.id}>
            <span>{words.join.joinedWith(other.name)}</span>
            <Button look="text" disabled={isWorking} onClick={() => void separate(other.id)}>
              {words.join.undo}
            </Button>
          </li>
        ))}
      </ul>
      <Problem id={`joined-${id}`}>{problem}</Problem>
    </>
  );
}
