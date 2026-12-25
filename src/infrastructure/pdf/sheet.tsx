import { Document, Page, View } from "@react-pdf/renderer";
import type { IntakeDocumentInput } from "@/application/ports";
import { pdf } from "@/content/pdf";
import type { ReportSection } from "@/domain/intake/types";
import { Care, only, Watch } from "./alerts";
import { CommonDay } from "./common-day";
import { Changes, Notes, Topics } from "./follow-up";
import { Goal } from "./goal";
import { Footer, Header } from "./header";
import { Breath } from "./line";
import { Figures, Section } from "./sections";
import { styles } from "./styles";

const PRODUCT = "Agenda Peso";

/** Onde a segunda folha começa, quando é a gente que decide. */
export type Turn = "routine" | "topics" | null;
/** Em que folha cada parte terminou. */
export type Landing = Record<"day" | "routine" | "notes", number>;

interface IntakeSheetProps extends IntakeDocumentInput {
  turn: Turn;
  onLand: (part: keyof Landing, page: number) => void;
}

export function IntakeSheet({ turn, onLand, ...input }: IntakeSheetProps) {
  const { report } = input;
  const section = (id: ReportSection["id"]) => report.sections.filter((candidate) => candidate.id === id);
  const landed = (part: keyof Landing) => <View render={({ pageNumber }) => (onLand(part, pageNumber), null)} />;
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
        <Breath />
        <Care alerts={report.alerts} />
        <Watch alerts={report.alerts} />
        <Breath />
        {section("goal").map((part) => (
          <Goal
            key={part.id}
            section={part}
            unruled={report.alerts.length > 0 && only(report.alerts, "watch").length === 0}
          />
        ))}
        <Breath />
        {section("health").map((part) => (
          <Section key={part.id} section={part} />
        ))}
        {report.figures.length > 0 && <Breath />}
        <Figures figures={report.figures} />
        <Breath />
        {section("day").map((part) => (
          <CommonDay key={part.id} section={part} />
        ))}
        {landed("day")}
        <Breath />
        <View break={turn === "routine"} />
        {section("routine").map((part) => (
          <Section key={part.id} section={part} />
        ))}
        {landed("routine")}
        <View break={turn === "topics"} />
        <Topics topics={report.topics} />
        <Changes changes={report.changes} />
        <Notes />
        {landed("notes")}
        <Footer {...input} />
      </Page>
    </Document>
  );
}
