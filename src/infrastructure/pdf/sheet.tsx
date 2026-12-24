import { Document, Page } from "@react-pdf/renderer";
import type { IntakeDocumentInput } from "@/application/ports";
import { pdf } from "@/content/pdf";
import type { ReportSection } from "@/domain/intake/types";
import { Alerts } from "./alerts";
import { Changes, Notes, Topics } from "./follow-up";
import { CommonDay } from "./common-day";
import { Footer, Header } from "./header";
import { Figures, Section } from "./sections";
import { styles } from "./styles";

const PRODUCT = "Agenda Peso";

interface IntakeSheetProps extends IntakeDocumentInput {
  /** O dia comum, as perguntas e as anotações ficam na mesma folha, se couberem em uma. */
  keepTogether: boolean;
  onDayPage: (page: number) => void;
}

export function IntakeSheet({ keepTogether, onDayPage, ...input }: IntakeSheetProps) {
  const { report } = input;
  const section = (id: ReportSection["id"]) => report.sections.filter((candidate) => candidate.id === id);
  return (
    <Document
      title={pdf.title}
      language="pt-BR"
      creator={PRODUCT}
      producer={PRODUCT}
      creationDate={new Date(report.submittedAt)}
    >
      <Page size="A4" style={styles.page}>
        <Header {...input} />
        <Alerts alerts={report.alerts} />
        {[...section("goal"), ...section("health")].map((part) => (
          <Section key={part.id} section={part} />
        ))}
        <Figures figures={report.figures} />
        {section("routine").map((part) => (
          <Section key={part.id} section={part} />
        ))}
        {section("day").map((part) => (
          <CommonDay key={part.id} section={part} keepTogether={keepTogether} onPage={onDayPage} />
        ))}
        <Topics topics={report.topics} />
        <Changes changes={report.changes} />
        <Notes />
        <Footer {...input} />
      </Page>
    </Document>
  );
}
