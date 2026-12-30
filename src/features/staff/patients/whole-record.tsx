"use client";

import type { PatientView } from "@/application/contracts";
import { patient as words } from "@/content/patients";
import { system } from "@/content/system";
import { DownloadIcon } from "@/design";
import { paths, useGateway, useNavigation } from "@/features/shell";
import { useAction } from "@/features/staff/shell";
import { ButtonLink, Confirm, Section } from "@/features/ui";
import { Joined } from "./same-person";
import styles from "./whole-record.module.css";

const { whole } = words;

/**
 * O que a pessoa pode pedir pela lei: uma cópia do que há sobre ela, e ser esquecida. Apagar só aparece quando pode ser
 * feito. Quando não pode, está escrito por quê, para ninguém descobrir depois de tocar.
 */
export function WholeRecord({ patient }: { patient: PatientView }) {
  const navigation = useNavigation();
  const { id, keeping } = patient;
  return (
    <Section title={whole.heading}>
      <div className={styles.whole}>
        <Joined patient={patient} />
        <ButtonLink look="text" href={navigation.href(paths.patientCopy(id))} icon={<DownloadIcon size="1.25rem" />}>
          {whole.copy}
        </ButtonLink>
        {keeping.status === "free" && <Erase patient={patient} />}
        {keeping.status === "kept_record" && <p className={styles.soft}>{whole.keptUntil(keeping.until)}</p>}
        {keeping.status === "unresolved_visit" && <p className={styles.soft}>{whole.unresolved}</p>}
      </div>
    </Section>
  );
}

function Erase({ patient: { id, name, next } }: { patient: PatientView }) {
  const gateway = useGateway("staff");
  const navigation = useNavigation();
  const { run, isWorking, problem, setProblem } = useAction();
  const erase = () =>
    run(async () => {
      const result = await gateway.erasePatient(id);
      if (!result.ok) return setProblem(whole.errors[result.error]);
      navigation.replace(paths.patients);
    });
  return (
    <Confirm
      look="text"
      open={whole.erase}
      question={whole.question(name)}
      detail={next ? whole.alsoCancels : null}
      confirm={whole.confirm}
      keep={whole.keep}
      waiting={isWorking ? system.working : null}
      problem={problem}
      onConfirm={() => void erase()}
    />
  );
}
