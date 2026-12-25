import { StyleSheet, Text, View } from "@react-pdf/renderer";
import { pdf } from "@/content/pdf";
import { WEIGHT } from "@/design/tokens";
import { joinDetails } from "@/domain/intake/join-details";
import type { ReportFigure, ReportSection } from "@/domain/intake/types";
import { Answer } from "./answer";
import { Line, Part, type Subject, subjectOf } from "./line";
import { styles } from "./styles";

const FIGURE = 16;

const local = StyleSheet.create({
  figure: { width: 108, paddingRight: 8 },
  classified: { flex: 1, flexDirection: "row", alignItems: "flex-end" },
  note: { flex: 1, paddingLeft: 9, paddingBottom: 0.5 },
  number: { fontSize: FIGURE, lineHeight: 1.15, fontWeight: WEIGHT.question },
});

export function Section({ section: { title, rows, unanswered } }: { section: ReportSection }) {
  const subject = subjectOf(title);
  return (
    <Part subject={subject}>
      {joinDetails(rows).map((row, index) => (
        <Line key={row.fieldId} subject={index === 0 ? subject : undefined} longest={row.value ?? ""}>
          <View style={styles.row}>
            <Text style={styles.question}>{row.label}</Text>
            <Answer value={row.value} />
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
          <View key={id} style={id === "bmi" ? local.classified : local.figure}>
            <View>
              <Text style={{ color: styles.question.color }}>{label}</Text>
              {value === null ? <Text>{note ?? pdf.notAnswered}</Text> : <Text style={local.number}>{value}</Text>}
            </View>
            {value !== null && note && <Text style={local.note}>{note}</Text>}
          </View>
        ))}
      </View>
    </Line>
  );
}
