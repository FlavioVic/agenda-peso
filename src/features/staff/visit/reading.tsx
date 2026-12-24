"use client";

import type { IntakeReport, VisitView } from "@/application/contracts";
import { consent } from "@/content/consent";
import { today as todayWords } from "@/content/today";
import { visit as words } from "@/content/visit";
import { slotAt } from "@/domain/scheduling/time";
import { useGateway, useNavigation } from "@/features/shell";
import { SendMessage } from "@/features/staff/shell";
import { Disclosure } from "@/features/ui";
import { Previous } from "./previous";
import { Alerts, Answers } from "./report";
import styles from "./visit.module.css";

/** O que se lê antes e durante: atenção, a última vez e as respostas. Em retorno, as respostas são as antigas. */
export function Reading({ view }: { view: VisitView }) {
  const { report, previous, lastIntake, olderReports } = view;
  const shown = report ?? lastIntake?.report ?? null;
  return (
    <div className={styles.reading}>
      <Situation view={view} />
      {shown && (
        <Alerts report={shown} from={report ? null : lastIntake && todayWords.next.alertsFrom(lastIntake.day)} />
      )}
      {previous && <Previous previous={previous} />}
      {!report && lastIntake && <h2 className={styles.from}>{words.report.fromBefore(lastIntake.day)}</h2>}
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
