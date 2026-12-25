"use client";

import type { IntakeReport, VisitView } from "@/application/contracts";
import { consent } from "@/content/consent";
import { today as todayWords } from "@/content/today";
import { visit as words } from "@/content/visit";
import { DownloadIcon } from "@/design";
import { slotAt } from "@/domain/scheduling/time";
import { paths, useGateway, useNavigation } from "@/features/shell";
import { SendMessage } from "@/features/staff/shell";
import { ButtonLink, Disclosure } from "@/features/ui";
import { Previous } from "./previous";
import { Alerts, Answers } from "./report";
import styles from "./visit.module.css";

/** Em retorno, as respostas são as antigas. */
const shownIn = ({ report, lastIntake }: VisitView) => report ?? lastIntake?.report ?? null;

/** O que não pode passar: se as respostas chegaram e do que cuidar. */
export function FirstLook({ view }: { view: VisitView }) {
  const { report, lastIntake } = view;
  const shown = shownIn(view);
  return (
    <div className={styles.first}>
      <Situation view={view} />
      {shown && (
        <Alerts report={shown} from={report ? null : lastIntake && todayWords.next.alertsFrom(lastIntake.day)} />
      )}
    </div>
  );
}

/** O que se lê antes e durante: a última vez e as respostas. */
export function Reading({ view }: { view: VisitView }) {
  const { report, previous, lastIntake, olderReports } = view;
  const navigation = useNavigation();
  const shown = shownIn(view);
  return (
    <div className={styles.reading}>
      {previous && <Previous previous={previous} />}
      {!report && lastIntake && (
        <div className={styles.before}>
          <h2 className={styles.from}>{words.report.fromBefore(lastIntake.day)}</h2>
          <ButtonLink
            look="text"
            href={navigation.href(paths.intakePdf(lastIntake.appointmentId))}
            icon={<DownloadIcon size="1.25rem" />}
          >
            {words.report.pdf}
          </ButtonLink>
        </div>
      )}
      {shown && <Answers report={shown} />}
      {report && <p className={styles.soft}>{words.report.sentAt(slotAt(report.submittedAt))}</p>}
      {olderReports.length > 0 && <Older reports={olderReports} />}
    </div>
  );
}

/** Se as respostas chegaram, quando; se não, a mensagem que pede, ali mesmo. */
function Situation({ view }: { view: VisitView }) {
  const { appointment, report, answersLocked } = view;
  const gateway = useGateway("staff");
  const navigation = useNavigation();
  const { id, kind, status, intake } = appointment;

  if (answersLocked && status === "confirmed") {
    return (
      <SendMessage
        appointmentId={id}
        kind="link"
        label={words.link.locked}
        before={async () => void (await gateway.renewPrivateLink(id))}
        onSent={navigation.refresh}
      />
    );
  }
  if (report) return null;
  // No retorno as respostas são opcionais: não se pede, só se mostra o que há.
  if (kind === "return") return null;
  return (
    <div className={styles.situation}>
      <p>{words.report.missing[intake]}</p>
      {status === "confirmed" && (
        <SendMessage appointmentId={id} kind="link" label={todayWords.next.askAnswers} onSent={navigation.refresh} />
      )}
    </div>
  );
}

function Older({ reports }: { reports: IntakeReport[] }) {
  return (
    <section className={styles.older} aria-label={words.report.olderHeading}>
      <h2 className={styles.from}>{words.report.olderHeading}</h2>
      {reports.map((report) => {
        const name = words.report.older(report.version, slotAt(report.submittedAt));
        return (
          <Disclosure key={report.version} open={name} close={consent.readLess}>
            <div className={styles.version}>
              <Answers report={report} />
            </div>
          </Disclosure>
        );
      })}
    </section>
  );
}
