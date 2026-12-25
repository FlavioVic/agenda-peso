import { StyleSheet, Text, View } from "@react-pdf/renderer";
import { pdf } from "@/content/pdf";
import { PAPER, WEIGHT } from "@/design/tokens";
import type { ReportAlert } from "@/domain/intake/types";
import { Line, subjectOf } from "./line";
import { BODY, COLUMN, styles } from "./styles";

const BLEED = 14;
const PADDING = 11;
/** Com muito cuidado junto, a letra grande em tudo deixa de destacar. */
const FEW = 2;
const SHORT_TITLE = 90;

const local = StyleSheet.create({
  /** As letras ficam na mesma coluna do resto da folha: só o fundo passa da margem. */
  care: {
    marginTop: 14,
    marginHorizontal: -BLEED,
    paddingHorizontal: BLEED,
    paddingBottom: PADDING,
    backgroundColor: PAPER.ink,
    color: PAPER.ground,
    ...BODY,
  },
  critical: { paddingTop: PADDING, paddingLeft: COLUMN.subject },
  subject: { position: "absolute", left: 0, top: PADDING + 5.5, fontWeight: WEIGHT.chosen },
  title: { fontWeight: WEIGHT.chosen, fontSize: 17, lineHeight: 1.16, marginBottom: 2 },
  crowded: { fontSize: 12.5 },
  detail: { color: PAPER.inkSoft },
});

export const only = (alerts: ReportAlert[], severity: ReportAlert["severity"]) =>
  alerts.filter((alert) => alert.severity === severity);

/** O que machuca, numa tarja com o nome dentro: é a primeira coisa que se lê, mesmo em cópia sem cor. */
export function Care({ alerts }: { alerts: ReportAlert[] }) {
  const critical = only(alerts, "critical");
  if (critical.length === 0) return null;
  const isCrowded = critical.length > FEW || critical.some(({ title }) => title.length > SHORT_TITLE);
  return (
    <View wrap={false} style={local.care}>
      {critical.map(({ id, title, detail }, index) => (
        <View key={id} style={local.critical}>
          {index === 0 && <Text style={[local.subject, isCrowded ? { top: PADDING + 1 } : {}]}>{pdf.critical}</Text>}
          <Text style={[local.title, isCrowded ? local.crowded : {}]}>{title}</Text>
          <Text>{detail}</Text>
        </View>
      ))}
    </View>
  );
}

export function Watch({ alerts }: { alerts: ReportAlert[] }) {
  const subject = subjectOf(pdf.alerts);
  if (alerts.length === 0) {
    return (
      <Line subject={subject}>
        <Text>{pdf.noAlerts}</Text>
      </Line>
    );
  }
  const hasCare = only(alerts, "critical").length > 0;
  return only(alerts, "watch").map(({ id, title, detail }, index) => (
    <Line key={id} subject={index === 0 ? subject : undefined} unruled={hasCare}>
      <Text style={styles.strong}>{title}</Text>
      <Text style={local.detail}>{detail}</Text>
    </Line>
  ));
}
