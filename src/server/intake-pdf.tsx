import { join } from "node:path";
import { Circle, Document, Font, G, Page, Path, Rect, renderToBuffer, StyleSheet, Svg, Text, View } from "@react-pdf/renderer";
import { Children, type ReactNode } from "react";
import { APP_NAME } from "@/config";
import { analyze } from "@/domain/intake/insights";
import { CONSULTATION_TOPICS } from "@/domain/intake/questions";
import { identity, keyFigures, reportSections, UNANSWERED } from "@/domain/intake/summary";
import type { Answers } from "@/domain/intake/types";
import { formatLongDay, formatTime, TIME_ZONE } from "@/domain/scheduling/time";
import type { AppointmentView } from "./db/queries";

type PdfAppointment = Pick<AppointmentView, "day" | "start" | "patientName" | "serviceName" | "mode">;

interface Props {
  appointment: PdfAppointment;
  answers: Answers;
  submittedAt: Date;
  today: Date;
}

/** O PDF não lê o theme.css: ao trocar o visual do site, troque também aqui. */
const COLORS = { ink: "#1a1d1b", muted: "#666c68", line: "#e2e4e2", soft: "#f4f5f4", brand: "#1f5c3a", pointer: "#ffb02e" };
const MARGIN = 48;
const NOTE_LINES = 20;

const TITLE_FONT = "Young Serif";
Font.register({
  family: TITLE_FONT,
  src: join(process.cwd(), "node_modules/@fontsource/young-serif/files/young-serif-latin-400-normal.woff"),
});
// A hifenização embutida segue as regras do inglês.
Font.registerHyphenationCallback((word) => [word]);

const styles = StyleSheet.create({
  page: {
    paddingTop: 40,
    paddingBottom: 56,
    paddingHorizontal: MARGIN,
    fontFamily: "Helvetica",
    fontSize: 10,
    lineHeight: 1.3,
    color: COLORS.ink,
  },
  header: { flexDirection: "row", justifyContent: "space-between", marginBottom: 18 },
  brand: { flexDirection: "row", alignItems: "center" },
  brandName: { marginLeft: 6, fontFamily: "Helvetica-Bold", fontSize: 13 },
  name: { marginBottom: 4, fontFamily: TITLE_FONT, fontSize: 22, lineHeight: 1.2 },
  figures: {
    flexDirection: "row",
    marginTop: 14,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 8,
    backgroundColor: COLORS.soft,
  },
  figure: { width: "20%", paddingRight: 6 },
  figureLabel: { marginBottom: 4, fontSize: 8.5, color: COLORS.muted },
  figureValue: { fontFamily: "Helvetica-Bold", fontSize: 13 },
  title: { marginTop: 12, marginBottom: 7, fontFamily: TITLE_FONT, fontSize: 13, color: COLORS.brand },
  alert: { marginBottom: 7, paddingLeft: 10, borderLeft: `2.5 solid ${COLORS.brand}` },
  bold: { fontFamily: "Helvetica-Bold" },
  row: { flexDirection: "row", paddingVertical: 3, borderBottom: `0.7 solid ${COLORS.line}` },
  rowLabel: { width: 150, paddingRight: 12, color: COLORS.muted },
  rowValue: { flex: 1 },
  muted: { color: COLORS.muted },
  topics: { flexDirection: "row", flexWrap: "wrap" },
  topic: { width: "50%", flexDirection: "row", alignItems: "center", paddingVertical: 2 },
  box: { width: 9, height: 9, marginRight: 7, borderRadius: 2, border: `0.8 solid ${COLORS.muted}` },
  noteLine: { height: 22, borderBottom: `0.7 solid ${COLORS.line}` },
  // Em uma A4 de 842 pontos. Com `bottom`, a biblioteca some com o rodapé.
  footer: {
    position: "absolute",
    left: MARGIN,
    right: MARGIN,
    top: 804,
    flexDirection: "row",
    justifyContent: "space-between",
    fontSize: 8,
    color: COLORS.muted,
  },
});

/** As fontes do próprio PDF só têm letras latinas: um emoji sairia como um símbolo trocado. */
const printable = (value: string) =>
  value
    .normalize("NFC")
    .replace(/[^\n\u0020-\u007e\u00a0-\u00ff–—‘’“”•…€]/gu, "")
    .trim();

/** O título anda junto com o primeiro item, para nunca sobrar sozinho no pé da página. */
function Section({ title, children }: { title: string; children: ReactNode }) {
  const [first, ...rest] = Children.toArray(children);
  return (
    <>
      <View wrap={false}>
        <Text style={styles.title}>{title}</Text>
        {first}
      </View>
      {rest}
    </>
  );
}

/** O mesmo desenho de components/logo.tsx e app/icon.svg, com os elementos do PDF. */
const LogoMark = () => (
  <Svg viewBox="0 0 512 512" style={{ width: 24, height: 24 }}>
    <G fill={COLORS.brand}>
      <Rect x={138} y={24} width={40} height={92} rx={20} />
      <Rect x={334} y={24} width={40} height={92} rx={20} />
      <Rect x={48} y={72} width={416} height={408} rx={84} />
    </G>
    <Path d="M116 316v20h280v-20c0-77-63-140-140-140s-140 63-140 140Z" fill="#ffffff" />
    <Path d="M256 330 322 232" stroke={COLORS.pointer} strokeWidth={30} strokeLinecap="round" />
    <Circle cx={256} cy={330} r={28} fill={COLORS.pointer} />
  </Svg>
);

function IntakeDocument({ appointment, answers, submittedAt, today }: Props) {
  const { alerts } = analyze(answers, today);
  const name = printable(appointment.patientName);
  return (
    <Document title={`Anamnese nutricional de ${name}`} author={APP_NAME} language="pt-BR">
      <Page size="A4" style={styles.page}>
        <View style={styles.footer} fixed>
          <Text>Respostas do paciente, sem revisão clínica. Uso restrito ao atendimento.</Text>
          <Text render={({ pageNumber, totalPages }) => `${pageNumber} de ${totalPages}`} />
        </View>
        <View style={styles.header} fixed>
          <View style={styles.brand}>
            <LogoMark />
            <Text style={styles.brandName}>{APP_NAME.toLowerCase()}</Text>
          </View>
          <Text style={styles.muted}>Anamnese nutricional</Text>
        </View>

        <Text style={styles.name}>{name}</Text>
        <Text style={styles.muted}>
          {identity(answers, today)}, preenchido em {submittedAt.toLocaleDateString("pt-BR", { timeZone: TIME_ZONE })}
        </Text>
        <Text style={styles.muted}>
          {appointment.serviceName}, {appointment.mode}: {formatLongDay(appointment.day).toLowerCase()}, {formatTime(appointment.start)}
        </Text>
        <View style={styles.figures}>
          {keyFigures(answers, today).map(({ label, value }) => (
            <View key={label} style={styles.figure}>
              <Text style={styles.figureLabel}>{label}</Text>
              <Text style={styles.figureValue}>{value || "–"}</Text>
            </View>
          ))}
        </View>

        {alerts.length > 0 && (
          <Section title="Atenção">
            {alerts.map((alert) => (
              <View key={alert.title} style={styles.alert} wrap={false}>
                <Text style={styles.bold}>{printable(alert.title)}</Text>
                <Text>{alert.detail}</Text>
              </View>
            ))}
            <Text style={styles.muted}>Avisos automáticos a partir das respostas. Não são diagnóstico.</Text>
          </Section>
        )}

        {reportSections(answers).map(({ title, rows }) => (
          <Section key={title} title={title}>
            {rows.map(({ label, value }) => (
              <View key={label} style={styles.row} wrap={value.length > 600}>
                <Text style={styles.rowLabel}>{label}</Text>
                <Text style={value ? styles.rowValue : [styles.rowValue, styles.muted]}>{printable(value) || UNANSWERED}</Text>
              </View>
            ))}
          </Section>
        ))}

        <Section title="Perguntar na consulta">
          <View style={styles.topics}>
            {CONSULTATION_TOPICS.map((topic) => (
              <View key={topic} style={styles.topic}>
                <View style={styles.box} />
                <Text>{topic}</Text>
              </View>
            ))}
          </View>
        </Section>

        <Section title="Anotações">
          <View wrap={false}>
            {Array.from({ length: NOTE_LINES }, (_, index) => (
              <View key={index} style={styles.noteLine} />
            ))}
          </View>
        </Section>
      </Page>
    </Document>
  );
}

export const intakePdf = (props: Props): Promise<Buffer> => renderToBuffer(<IntakeDocument {...props} />);

/** Ex.: anamnese-ana-souza-2026-12-24.pdf */
export function intakePdfName({ patientName, day }: Pick<PdfAppointment, "patientName" | "day">): string {
  const slug = patientName
    .normalize("NFD")
    .replace(/[^a-zA-Z ]/g, "")
    .trim()
    .toLowerCase()
    .replace(/ +/g, "-");
  return `${["anamnese", slug, day].filter(Boolean).join("-")}.pdf`;
}
