"use client";

import type { IntakeReport, VisitView } from "@/application/contracts";
import { consent } from "@/content/consent";
import { today as todayWords } from "@/content/today";
import { visit as words } from "@/content/visit";
import { lowerFirst } from "@/domain/intake/display";
import { slotAt } from "@/domain/scheduling/time";
import { useGateway, useNavigation } from "@/features/shell";
import { SendMessage } from "@/features/staff/shell";
import { Disclosure } from "@/features/ui";
import { Previous } from "./previous";
import { DayStrip } from "./day-strip";
import { Alerts, Consulted, Summary, Wanted } from "./report";
import styles from "./reading.module.css";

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

/** O que ficou da última vez e o que a pessoa quer agora, com as palavras dela. É por aqui que a conversa começa. */
export function InTheirWords({ view }: { view: VisitView }) {
  const { report, previous, lastIntake, summary } = view;
  const shown = shownIn(view);
  if (!previous && !shown) return null;
  // De quando são as palavras: a atenção pode estar longe daqui, e no retorno elas têm meses.
  const said = report
    ? lowerFirst(words.report.sentAt(slotAt(report.submittedAt)))
    : lastIntake && todayWords.next.alertsFrom(lastIntake.day);
  return (
    <div className={styles.words}>
      {previous && <Previous previous={previous} />}
      {shown && <Wanted report={shown} aside={said} />}
      {summary && <Summary summary={summary} />}
    </div>
  );
}

/** O dia da pessoa, de manhã a noite, e embaixo o que se consulta durante a conversa. */
export function Details({ view }: { view: VisitView }) {
  const { report, olderReports } = view;
  const shown = shownIn(view);
  if (!shown) return null;
  return (
    <div className={styles.details}>
      <DayStrip report={shown} />
      <Consulted report={shown} isOld={!report} />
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
      <h2 className={styles.soft}>{words.report.olderHeading}</h2>
      {reports.map((report) => {
        const name = words.report.older(report.version, slotAt(report.submittedAt));
        return (
          <Disclosure key={report.version} open={name} close={consent.readLess}>
            <div className={styles.version}>
              <Wanted report={report} />
              <DayStrip report={report} />
              <Consulted report={report} />
            </div>
          </Disclosure>
        );
      })}
    </section>
  );
}
