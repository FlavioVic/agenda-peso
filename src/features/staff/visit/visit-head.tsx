import type { ReactNode } from "react";
import type { IntakeReport, StaffAppointment } from "@/application/contracts";
import { appointment as appointmentWords } from "@/content/appointment";
import { ageText } from "@/content/today";
import { visit as words } from "@/content/visit";
import { DownloadIcon, WhatsAppIcon } from "@/design";
import { whatsappUrl } from "@/domain/notices/whatsapp";
import { paths } from "@/features/shell";
import { ButtonLink, Title } from "@/features/ui";
import { classes } from "@/features/ui/classes";
import styles from "./visit.module.css";

const LONG_NAME = 26;

interface VisitHeadProps {
  appointment: StaffAppointment;
  /** A mais nova que houver, desta consulta ou da última. */
  report: IntakeReport | null;
  /** Nulo enquanto esta consulta não tem respostas. */
  pdfHref: string | null;
  /** O botão que leva às anotações no celular. */
  children: ReactNode;
}

export function VisitHead({ appointment, report, pdfHref, children }: VisitHeadProps) {
  const { patient, kind, mode, meetingUrl } = appointment;
  const person = [report?.age == null ? null : ageText(report.age), report?.sexAtBirth].filter(Boolean).join(", ");
  return (
    <header className={styles.head}>
      <div className={classes(styles.name, patient.name.length > LONG_NAME && styles.long)}>
        <Title screenId={`visit ${appointment.id}`}>{patient.name}</Title>
      </div>
      <p className={styles.when}>
        <b>{words.when(appointment)}</b> <span>{appointmentWords.type(kind, mode)}</span>
      </p>
      {person && (
        <p className={styles.soft}>
          {person}
          {report?.guardianName && `. ${words.report.guardian(report.guardianName)}`}
        </p>
      )}
      <div className={styles.links}>
        {children}
        {meetingUrl && (
          <ButtonLink look="quiet" href={meetingUrl} target="_blank" rel="noopener noreferrer">
            {words.call}
          </ButtonLink>
        )}
        <ButtonLink look="text" to={paths.patient(patient.id)}>
          {words.seePatient}
        </ButtonLink>
        <ButtonLink
          look="text"
          href={whatsappUrl(patient.phone)}
          target="_blank"
          rel="noopener noreferrer"
          icon={<WhatsAppIcon size="1.25rem" />}
        >
          {words.whatsapp}
        </ButtonLink>
        {pdfHref && (
          <ButtonLink look="text" href={pdfHref} icon={<DownloadIcon size="1.25rem" />}>
            {words.report.pdf}
          </ButtonLink>
        )}
      </div>
    </header>
  );
}
