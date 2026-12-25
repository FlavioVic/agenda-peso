import { StyleSheet, Text } from "@react-pdf/renderer";
import { pdf } from "@/content/pdf";
import { PAPER, WEIGHT } from "@/design/tokens";
import type { ReportAlert } from "@/domain/intake/types";
import { Line, subjectOf } from "./line";

const local = StyleSheet.create({
  critical: { fontWeight: WEIGHT.chosen, fontSize: 16, lineHeight: 1.18, marginBottom: 1 },
  watch: { fontWeight: WEIGHT.chosen, fontSize: 11.5 },
  detail: { color: PAPER.inkSoft },
});

const GROUPS = [
  { severity: "critical", subject: pdf.critical },
  { severity: "watch", subject: pdf.alerts },
] as const;

/** O que machuca primeiro: letra maior, mais peso e a aba preta. */
export function Alerts({ alerts }: { alerts: ReportAlert[] }) {
  if (alerts.length === 0) {
    return (
      <Line subject={subjectOf(pdf.alerts)}>
        <Text>{pdf.noAlerts}</Text>
      </Line>
    );
  }
  return GROUPS.flatMap(({ severity, subject }) =>
    alerts
      .filter((alert) => alert.severity === severity)
      .map(({ id, title, detail }, index) => (
        <Line key={id} subject={index === 0 ? subjectOf(subject) : undefined} tab={severity === "critical"}>
          <Text style={local[severity]}>{title}</Text>
          <Text style={local.detail}>{detail}</Text>
        </Line>
      )),
  );
}
