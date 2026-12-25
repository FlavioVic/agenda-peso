import type { IntakeReport, Slot, StaffAppointment } from "@/application/contracts";
import { appointment as appointmentWords } from "@/content/appointment";
import { capitalize, clock, longDay } from "@/content/format";
import { ageText, today as todayWords } from "@/content/today";
import { patient as patientWords } from "@/content/patients";
import { visit as words } from "@/content/visit";
import { DownloadIcon, WhatsAppIcon } from "@/design";
import { FIELDS } from "@/domain/intake/fields";
import { whatsappUrl } from "@/domain/notices/whatsapp";
import { paths } from "@/features/shell";
import { ButtonLink, Title } from "@/features/ui";
import { classes } from "@/features/ui/classes";
import { minutesUntil } from "./timing";
import styles from "./visit-head.module.css";

const LONG_NAME = 26;

interface VisitHeadProps {
  appointment: StaffAppointment;
  now: Slot;
  /** A mais nova que houver, desta consulta ou da última. */
  report: IntakeReport | null;
  /** Nulo enquanto a pessoa nunca respondeu. */
  pdfHref: string | null;
  /** Disse que é a primeira, e já existe ficha com esse nome e esse WhatsApp. */
  matchesFile: boolean;
}

/** "58 anos, masculino". Quem preferiu conversar sobre o sexo ao nascer aparece nos assuntos da consulta, e não aqui. */
function whoIs({ age, sexAtBirth }: IntakeReport) {
  const sex = sexAtBirth === FIELDS.sexAtBirth.options.discuss ? null : sexAtBirth?.toLowerCase();
  return [age === null ? null : ageText(age), sex].filter(Boolean).join(", ");
}

export function VisitHead({ appointment, now, report, pdfHref, matchesFile }: VisitHeadProps) {
  const { patient, kind, mode, meetingUrl, day, start } = appointment;
  const person = report ? whoIs(report) : "";
  const until = minutesUntil(appointment, now);
  // Quem está a minutos dela sabe que é hoje.
  const when = until === null ? capitalize(longDay(day)) : todayWords.next.startsIn(until);
  return (
    <header className={styles.head}>
      <div className={classes(styles.name, patient.name.length > LONG_NAME && styles.long)}>
        <Title screenId={`visit ${appointment.id}`}>{patient.name}</Title>
      </div>
      <p className={styles.when}>
        <b>{clock(start)}</b> <span>{when}</span>
      </p>
      <p className={styles.soft}>
        {appointmentWords.type(kind, mode)}
        {person && `. ${capitalize(person)}`}
        {report?.guardianName && `. ${words.report.guardian(report.guardianName)}`}
      </p>
      {matchesFile && <p className={styles.same}>{patientWords.duplicate}</p>}
      <div className={styles.links}>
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
