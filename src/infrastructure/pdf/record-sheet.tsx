import { Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { RecordDocumentInput } from "@/application/ports";
import { kindNames, modeNames } from "@/content/booking";
import { clock, fullDate, longDay } from "@/content/format";
import { pdf } from "@/content/pdf";
import { PAPER, WEIGHT } from "@/design/tokens";
import { measureText } from "@/domain/patient/measure-text";
import { MEASURES } from "@/domain/patient/measures";
import { formatPhone } from "@/domain/patient/phone";
import type { Day } from "@/domain/scheduling/types";
import { Line, Part, subjectOf } from "./line";
import { Signature } from "./signature";
import { BODY, MARGIN, styles } from "./styles";

const PRODUCT = "Agenda Peso";
const { record: words } = pdf;

const local = StyleSheet.create({
  strip: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", marginBottom: 16 },
  small: { fontSize: 9, color: PAPER.inkQuiet },
  name: { fontWeight: WEIGHT.question, fontSize: 28, lineHeight: 1.1, marginBottom: 6 },
  when: { fontWeight: WEIGHT.chosen, marginBottom: 2 },
  visit: { marginBottom: 6 },
  block: { marginTop: 5 },
  footer: {
    position: "absolute",
    left: MARGIN.left,
    right: MARGIN.right,
    bottom: 28,
    textAlign: "right",
    fontSize: 9,
    color: PAPER.inkQuiet,
  },
});

type Visit = RecordDocumentInput["visits"][number];
type Measurements = RecordDocumentInput["measurements"];

/** A ficha para ler: quem é, cada consulta com o que foi escrito, e as medidas. As respostas vão em folhas próprias. */
export function RecordSheet({ patientName, phone, day, visits, measurements }: RecordDocumentInput) {
  const history = subjectOf(words.visits);
  const figures = subjectOf(words.measures);
  return (
    <Document title={words.title} language="pt-BR" creator={PRODUCT} producer={PRODUCT}>
      <Page size="A4" style={styles.page}>
        <View style={local.strip}>
          <Signature capHeight={8.5} />
          <Text style={local.small}>{words.takenOn(day)}</Text>
        </View>
        <View style={BODY}>
          <Text style={local.name}>{patientName}</Text>
          <Text>{formatPhone(phone)}</Text>
        </View>
        {visits.length > 0 && (
          <Part subject={history}>
            {visits.map((visit, index) => (
              <Line
                key={`${visit.day} ${visit.start}`}
                subject={index === 0 ? history : undefined}
                longest={[visit.note, ...visit.agreement].join("\n")}
              >
                <VisitRow visit={visit} />
              </Line>
            ))}
          </Part>
        )}
        {measurements.length > 0 && (
          <Part subject={figures}>
            {byDay(measurements).map(([measuredOn, taken], index) => (
              <Line key={measuredOn} subject={index === 0 ? figures : undefined}>
                <View style={styles.row}>
                  <Text style={styles.question}>{fullDate(measuredOn)}</Text>
                  <Text style={styles.answer}>{taken.join("\n")}</Text>
                </View>
              </Line>
            ))}
          </Part>
        )}
        <Text style={local.footer} fixed render={({ pageNumber, totalPages }) => pdf.page(pageNumber, totalPages)} />
      </Page>
    </Document>
  );
}

function VisitRow({ visit: { day, start, kind, mode, status, hasAnswers, agreement, note } }: { visit: Visit }) {
  return (
    <View style={local.visit}>
      <Text style={local.when}>{`${longDay(day)} de ${day.slice(0, 4)}, ${clock(start)}`}</Text>
      <Text>{`${kindNames[kind]}, ${modeNames[mode].toLowerCase()}. ${words.status[status]}`}</Text>
      {hasAnswers && <Text style={styles.quiet}>{words.answersApart}</Text>}
      {agreement.length > 0 && (
        <View style={local.block}>
          <Text style={styles.quiet}>{words.agreed}</Text>
          {agreement.map((item, index) => (
            <Text key={index}>{`• ${item}`}</Text>
          ))}
        </View>
      )}
      {note && (
        <View style={local.block}>
          <Text style={styles.quiet}>{words.note}</Text>
          <Text>{note}</Text>
        </View>
      )}
    </View>
  );
}

function byDay(measurements: Measurements): [Day, string[]][] {
  const days = new Map<Day, string[]>();
  for (const { measureId, day, value, method } of measurements) {
    const measure = MEASURES.find(({ id }) => id === measureId);
    if (!measure) continue;
    const written = `${measure.label}: ${measureText(value, measure)}${method ? ` (${method})` : ""}`;
    days.set(day, [...(days.get(day) ?? []), written]);
  }
  return [...days].toReversed();
}
