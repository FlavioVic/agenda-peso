"use client";

import { useState } from "react";
import type { PatientView, ScreenProps, StaffAppointment } from "@/application/contracts";
import { appointment as appointmentWords } from "@/content/appointment";
import { consent } from "@/content/consent";
import { patient as words } from "@/content/patients";
import { today } from "@/content/today";
import { visit as visitWords } from "@/content/visit";
import { WhatsAppIcon } from "@/design";
import type { ReportChange } from "@/domain/intake/types";
import { whatsappUrl } from "@/domain/notices/whatsapp";
import { formatPhone } from "@/domain/patient/phone";
import { Link, paths, useNavigation } from "@/features/shell";
import { called } from "@/features/staff/agenda/called";
import { Page } from "@/features/staff/shell";
import { Button, ButtonLink, Disclosure, Section, Unfold } from "@/features/ui";
import { tie } from "@/features/ui/tie";
import { EditPerson } from "./edit-person";
import { History } from "./history";
import { Measures } from "./measures";
import styles from "./patient.module.css";

/** Quantas mudanças cabem antes de a lista empurrar a história para fora da tela. */
const SHOWN_CHANGES = 4;

/** A ficha: o que vem agora, o que mudou, como as medidas andaram e tudo o que já aconteceu. */
export function PatientScreen({ initial }: ScreenProps<"PatientScreen">) {
  const { id, name, phone, next, visits, changes, measures, samePhone } = initial;
  const [isEditing, setEditing] = useState(false);
  const [isCorrected, setCorrected] = useState(false);

  return (
    <Page
      id={`patient ${id}`}
      title={name}
      hint={<span className={styles.phone}>{formatPhone(phone)}</span>}
      actions={
        <>
          <Button
            look="text"
            aria-expanded={isEditing}
            aria-controls="edit-person"
            onClick={() => {
              setCorrected(false);
              setEditing((before) => !before);
            }}
          >
            {words.edit.open}
          </Button>
          <ButtonLink
            look="text"
            href={whatsappUrl(phone)}
            target="_blank"
            rel="noopener noreferrer"
            icon={<WhatsAppIcon size="1.25rem" />}
          >
            {visitWords.whatsapp}
          </ButtonLink>
        </>
      }
    >
      {samePhone.length > 0 && (
        <ul className={styles.samePhone}>
          {samePhone.map((other) => (
            <li key={other.id}>
              <Link to={paths.patient(other.id)}>{words.samePhone(other.name)}</Link>
            </li>
          ))}
        </ul>
      )}
      <Unfold id="edit-person" isOpen={isEditing}>
        {/* Fechou sem salvar: da próxima vez, abre com o que está na ficha. */}
        <EditPerson
          key={`${name} ${phone} ${isEditing}`}
          patient={{ id, name, phone }}
          isOpen={isEditing}
          onKeep={() => setEditing(false)}
          onDone={() => {
            setCorrected(true);
            setEditing(false);
          }}
        />
      </Unfold>
      <p role="status" className={styles.corrected}>
        {isCorrected && words.edit.done}
      </p>
      <div className={styles.columns}>
        <div className={styles.now}>
          {next ? <Next next={next} /> : <NoNext patient={initial} />}
          {changes.length > 0 && <Changes changes={changes} />}
        </div>
        <div className={styles.measures}>
          <Measures patientId={id} series={measures} />
        </div>
        <div className={styles.history}>
          <History visits={visits} measures={measures} />
        </div>
      </div>
    </Page>
  );
}

/** Quem liga para marcar o retorno: a semana abre no encaixe, com a pessoa já escolhida. */
function NoNext({ patient: { id, name, phone, visits } }: { patient: PatientView }) {
  const { push } = useNavigation();
  const lastVisit = visits.find(({ appointment }) => appointment.status === "completed")?.appointment.day ?? null;
  return (
    <div>
      <p className={styles.noNext}>{words.noNext}</p>
      <div className={styles.open}>
        <Button
          wide
          onClick={() => {
            called.leave({ id, name, phone, lastVisit });
            push(paths.week);
          }}
        >
          {words.book}
        </Button>
      </div>
    </div>
  );
}

function Next({ next }: { next: StaffAppointment }) {
  const { kind, mode, intake } = next;
  return (
    <section aria-labelledby="next-visit" className={styles.next}>
      <h2 id="next-visit" className={styles.label}>
        {words.next}
      </h2>
      <p className={styles.when}>{tie(visitWords.when(next))}</p>
      <p className={styles.soft}>{appointmentWords.type(kind, mode)}</p>
      {kind === "first" && intake !== "sent" && <p className={styles.soft}>{visitWords.report.missing[intake]}</p>}
      <div className={styles.open}>
        <ButtonLink wide to={paths.visit(next.id)}>
          {today.next.open}
        </ButtonLink>
      </div>
    </section>
  );
}

function Changes({ changes }: { changes: ReportChange[] }) {
  const rest = changes.slice(SHOWN_CHANGES);
  return (
    <Section title={words.changes.heading}>
      <ChangeList changes={changes.slice(0, SHOWN_CHANGES)} />
      {rest.length > 0 && (
        <Disclosure open={consent.readAll} close={consent.readLess}>
          <ChangeList changes={rest} />
        </Disclosure>
      )}
    </Section>
  );
}

const ChangeList = ({ changes }: { changes: ReportChange[] }) => (
  <ul className={styles.changes}>
    {changes.map((change) => (
      <li key={change.label}>{words.changes.line(change)}</li>
    ))}
  </ul>
);
