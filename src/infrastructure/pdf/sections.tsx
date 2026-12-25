import { StyleSheet, Text, View } from "@react-pdf/renderer";
import { pdf } from "@/content/pdf";
import { WEIGHT } from "@/design/tokens";
import { joinDetails } from "@/domain/intake/join-details";
import type { ReportFigure, ReportSection } from "@/domain/intake/types";
import { Answer } from "./answer";
import { Line, Part, type Subject, subjectOf } from "./line";
import { COLUMN, styles } from "./styles";

const local = StyleSheet.create({
  figure: { width: COLUMN.question },
  number: { fontSize: 20, lineHeight: 1.15, fontWeight: WEIGHT.question },
});

export function Section({ section: { title, rows, unanswered } }: { section: ReportSection }) {
  const subject = subjectOf(title);
  return (
    <Part subject={subject}>
      {joinDetails(rows).map((row, index) => (
        <Line key={row.fieldId} subject={index === 0 ? subject : undefined} longest={row.value ?? ""}>
          <View style={styles.row}>
            <Text style={styles.question}>{row.label}</Text>
            <Answer {...row} />
          </View>
        </Line>
      ))}
      <Unanswered labels={unanswered} subject={rows.length === 0 ? subject : undefined} />
    </Part>
  );
}

export function Unanswered({ labels, subject }: { labels: string[]; subject: Subject | undefined }) {
  if (labels.length === 0) return null;
  return (
    <Line subject={subject}>
      <Text style={styles.quiet}>{pdf.unanswered(labels)}</Text>
    </Line>
  );
}

/** Sem cor de bom ou ruim: a faixa vai escrita. */
export function Figures({ figures }: { figures: ReportFigure[] }) {
  if (figures.length === 0) return null;
  return (
    <Line subject={subjectOf(pdf.figures)}>
      <View style={styles.row}>
        {figures.map(({ id, label, value, note }) => (
          <View key={id} style={id === "bmi" ? styles.answer : local.figure}>
            <Text style={{ color: styles.question.color }}>{label}</Text>
            {value !== null && <Text style={local.number}>{value}</Text>}
            <Text>{note ?? (value === null ? pdf.notAnswered : "")}</Text>
          </View>
        ))}
      </View>
    </Line>
  );
}
