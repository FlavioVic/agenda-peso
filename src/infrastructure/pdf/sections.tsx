import { StyleSheet, Text, View } from "@react-pdf/renderer";
import { pdf } from "@/content/pdf";
import { WEIGHT } from "@/design/tokens";
import { FIELDS } from "@/domain/intake/fields";
import type { ReportFigure, ReportRow, ReportSection } from "@/domain/intake/types";
import { Answer } from "./answer";
import { Line } from "./line";
import { COLUMN, styles } from "./styles";

const local = StyleSheet.create({
  figure: { width: COLUMN.question },
  number: { fontSize: 20, lineHeight: 1.15, fontWeight: WEIGHT.question },
});

/** De onde sai o "sim" e o campo que conta o resto. */
const DETAILS: Record<string, string> = {
  takesMedication: "medications",
  allergy: "allergyFoods",
  exercises: "activities",
};

/** "Atividade física: sim" e, na coluna da resposta, qual é. Uma linha a menos para ler, sem esconder nada. */
export function joinDetails(rows: ReportRow[]): ReportRow[] {
  const joined: ReportRow[] = [];
  for (const row of rows) {
    const gate = joined.at(-1);
    const isDetail = gate !== undefined && DETAILS[gate.fieldId] === row.fieldId;
    if (isDetail && row.value !== null && gate.value === FIELDS.exercises.options.yes) {
      joined[joined.length - 1] = { ...row, label: `${gate.label}:\u00A0${gate.value.toLowerCase()}` };
    } else joined.push(row);
  }
  return joined;
}

export function Section({ section: { title, rows, unanswered } }: { section: ReportSection }) {
  return (
    <>
      {joinDetails(rows).map((row, index) => (
        <Line key={row.fieldId} subject={index === 0 ? title : undefined} longest={row.value ?? ""}>
          <View style={styles.row}>
            <Text style={styles.question}>{row.label}</Text>
            <Answer {...row} />
          </View>
        </Line>
      ))}
      <Unanswered labels={unanswered} subject={rows.length === 0 ? title : undefined} />
    </>
  );
}

export function Unanswered({ labels, subject }: { labels: string[]; subject: string | undefined }) {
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
    <Line subject={pdf.figures}>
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
