import { StyleSheet, Text, View } from "@react-pdf/renderer";
import type { IntakeDocumentInput } from "@/application/ports";
import { kindNames, modeNames } from "@/content/booking";
import { clock, count, fullDate, weekday } from "@/content/format";
import { pdf } from "@/content/pdf";
import { PAPER, WEIGHT } from "@/design/tokens";
import { FIELDS } from "@/domain/intake/fields";
import { slotAt } from "@/domain/scheduling/time";
import { BODY, MARGIN } from "./styles";
import { Signature } from "./signature";

const LONG_NAME = 26;
/** O rodapé tem uma linha só, e o nome inteiro já está no alto da primeira folha. */
const FOOTER_NAME = 70;

const header = StyleSheet.create({
  strip: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", marginBottom: 26 },
  small: { fontSize: 9, color: PAPER.inkQuiet },
  main: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 24,
    marginBottom: 8,
    ...BODY,
  },
  person: { flex: 1 },
  name: { fontWeight: WEIGHT.question, fontSize: 31, lineHeight: 1.08, marginBottom: 9 },
  longName: { fontSize: 22 },
  facts: { marginBottom: 2 },
  age: { fontWeight: WEIGHT.chosen, fontSize: 14 },
  visit: { alignItems: "flex-end" },
  hour: {
    fontWeight: WEIGHT.chosen,
    fontSize: 31,
    lineHeight: 1.08,
    paddingBottom: 3,
    marginBottom: 7,
    borderBottomWidth: 2,
    borderBottomColor: PAPER.mark,
  },
  footer: {
    position: "absolute",
    left: MARGIN.left,
    right: MARGIN.right,
    bottom: 28,
    flexDirection: "row",
    justifyContent: "space-between",
    fontSize: 9,
    color: PAPER.inkQuiet,
  },
});

const orSilence = (label: string, value: string | null) => `${label}: ${(value ?? pdf.notAnswered).toLowerCase()}`;

export function Header({ patientName, kind, mode, day, start, report }: IntakeDocumentInput) {
  const sent = slotAt(report.submittedAt);
  return (
    <>
      <View style={header.strip}>
        <Signature capHeight={8.5} />
        <Text style={header.small}>
          {`${pdf.version(report.version)}. ${pdf.sent(sent.day)}, ${clock(sent.start)}`}
        </Text>
      </View>
      <View style={header.main}>
        <View style={header.person}>
          <Text style={[header.name, patientName.length > LONG_NAME ? header.longName : {}]}>{patientName}</Text>
          <Text style={header.facts}>
            <Text style={header.age}>
              {report.age === null ? orSilence(FIELDS.birthDate.label, null) : count(report.age, "ano", "anos")}
            </Text>
            {report.guardianName && `   ${pdf.guardian(report.guardianName)}`}
          </Text>
          <Text>{orSilence(FIELDS.sexAtBirth.label, report.sexAtBirth)}</Text>
        </View>
        <View style={header.visit}>
          <Text style={header.hour}>{clock(start)}</Text>
          <Text>{`${weekday(day)}, ${fullDate(day)}`}</Text>
          <Text>{`${kindNames[kind]}, ${modeNames[mode].toLowerCase()}`}</Text>
        </View>
      </View>
    </>
  );
}

export function Footer({ patientName, day, start }: IntakeDocumentInput) {
  const name = patientName.length > FOOTER_NAME ? `${patientName.slice(0, FOOTER_NAME).trimEnd()}…` : patientName;
  return (
    <View style={header.footer} fixed>
      <Text>{`${name}, ${fullDate(day)}, ${clock(start)}`}</Text>
      <Text render={({ pageNumber, totalPages }) => pdf.page(pageNumber, totalPages)} />
    </View>
  );
}
