import { Document, Font, Page, renderToBuffer, StyleSheet, Text, View } from "@react-pdf/renderer";
import { Children, type ReactNode } from "react";
import { APP_NAME } from "@/config";
import { formatNumber } from "@/domain/intake/answers";
import { analyze, headline } from "@/domain/intake/insights";
import { frequencyRows, mealRows, summarySections } from "@/domain/intake/summary";
import type { Answers } from "@/domain/intake/types";
import { formatPhone } from "@/domain/patient";
import { formatLongDay, formatTime, fromInstant } from "@/domain/scheduling/time";
import type { AppointmentView } from "./db/queries";

type PdfAppointment = Pick<AppointmentView, "day" | "start" | "patientName" | "patientPhone" | "patientEmail" | "serviceName" | "mode">;

interface Props {
  appointment: PdfAppointment;
  answers: Answers;
  submittedAt: Date;
  today: Date;
}

/** O PDF não lê o theme.css: ao trocar o visual do site, troque também aqui. */
const COLORS = { ink: "#1f2a14", muted: "#5a6350", line: "#b9c0b0", soft: "#f3f4ef", brand: "#2f5a2b", accent: "#a3192f" };

// A hifenização embutida segue as regras do inglês.
Font.registerHyphenationCallback((word) => [word]);

const styles = StyleSheet.create({
  page: {
    paddingTop: 40,
    paddingBottom: 56,
    paddingHorizontal: 44,
    fontFamily: "Helvetica",
    fontSize: 10,
    lineHeight: 1.4,
    color: COLORS.ink,
  },
  header: { flexDirection: "row", justifyContent: "space-between", paddingBottom: 8, borderBottom: `2 solid ${COLORS.brand}` },
  brand: { fontFamily: "Helvetica-Bold", color: COLORS.brand },
  name: { marginTop: 18, fontFamily: "Helvetica-Bold", fontSize: 20, lineHeight: 1.2 },
  lead: { marginTop: 6, fontSize: 11 },
  facts: { flexDirection: "row", flexWrap: "wrap", marginTop: 12, padding: 10, backgroundColor: COLORS.soft },
  fact: { width: "50%", paddingVertical: 2, paddingRight: 10 },
  title: { marginTop: 18, marginBottom: 6, fontFamily: "Helvetica-Bold", fontSize: 13, lineHeight: 1.2, color: COLORS.brand },
  row: { flexDirection: "row", paddingVertical: 4, borderBottom: `0.5 solid ${COLORS.line}` },
  rowLabel: { width: "36%", paddingRight: 12, color: COLORS.muted },
  rowValue: { width: "64%" },
  item: { marginBottom: 5, paddingLeft: 8, borderLeft: `2 solid ${COLORS.line}` },
  alert: { borderLeft: `2 solid ${COLORS.accent}` },
  bold: { fontFamily: "Helvetica-Bold" },
  muted: { color: COLORS.muted },
  footer: {
    position: "absolute",
    left: 44,
    right: 44,
    // Em uma A4 de 842 pontos. Com `bottom`, a biblioteca some com o rodapé.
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

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row} wrap={value.length > 600}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{printable(value)}</Text>
    </View>
  );
}

function IntakeDocument({ appointment, answers, submittedAt, today }: Props) {
  const { alerts, questions, age, bmi } = analyze(answers, today);
  const name = printable(appointment.patientName);
  const sent = fromInstant(submittedAt);
  const facts = [
    ["Consulta", `${formatLongDay(appointment.day)}, ${formatTime(appointment.start)}`],
    ["Tipo", `${appointment.serviceName}, ${appointment.mode}`],
    ["WhatsApp", formatPhone(appointment.patientPhone)],
    ["E-mail", appointment.patientEmail],
    ["Respondida em", `${formatLongDay(sent.day)}, ${formatTime(sent.minutes)}`],
    ["IMC relatado", bmi && `${formatNumber(bmi.value)} (${bmi.label})`],
  ].filter(([, value]) => value);
  const sections = summarySections(answers, today);
  const unanswered = sections.flatMap((section) => section.unanswered);
  const meals = mealRows(answers).filter((meal) => meal.eaten);
  const frequency = [...frequencyRows(answers, "staple"), ...frequencyRows(answers, "ultraProcessed")].filter((row) => row.level !== null);

  return (
    <Document title={`Anamnese nutricional de ${name}`} author={APP_NAME} language="pt-BR">
      <Page size="A4" style={styles.page}>
        <View style={styles.footer} fixed>
          <Text>Respostas relatadas pelo paciente. Documento confidencial.</Text>
          <Text render={({ pageNumber, totalPages }) => `${name}, página ${pageNumber} de ${totalPages}`} />
        </View>
        <View style={styles.header}>
          <Text style={styles.brand}>{APP_NAME}</Text>
          <Text style={styles.muted}>Anamnese nutricional</Text>
        </View>
        <Text style={styles.name}>{name}</Text>
        <Text style={styles.lead}>{printable(headline(answers, age))}</Text>
        <View style={styles.facts}>
          {facts.map(([label, value]) => (
            <Text key={label} style={styles.fact}>
              <Text style={styles.muted}>{label}: </Text>
              {value}
            </Text>
          ))}
        </View>

        <Section title="Pontos de atenção">
          {alerts.map((alert) => (
            <View key={alert.title} style={[styles.item, styles.alert]} wrap={false}>
              <Text style={styles.bold}>{printable(alert.title)}</Text>
              <Text>{printable(alert.detail)}</Text>
            </View>
          ))}
          <Text style={styles.muted}>
            {alerts.length === 0 && "Nenhuma regra automática disparou. Isso não descarta riscos. "}
            Avisos automáticos a partir do que a pessoa relatou. Não são diagnóstico.
          </Text>
        </Section>

        <Section title="Para aprofundar na consulta">
          {questions.map((question) => (
            <Text key={question} style={styles.item}>
              {printable(question)}
            </Text>
          ))}
        </Section>

        {sections
          .filter((section) => section.answered.length > 0)
          .map((section) => (
            <Section key={section.title} title={section.title}>
              {section.answered.map((row) => (
                <Row key={row.label} {...row} />
              ))}
            </Section>
          ))}

        {meals.length > 0 && (
          <Section title="O dia anterior no prato">
            {meals.map((meal) => (
              <Row
                key={meal.label}
                label={[meal.label, meal.eaten === "Fiz" && meal.time].filter(Boolean).join(", ")}
                value={
                  meal.eaten === "Fiz"
                    ? [meal.food || "Sem detalhes", meal.place && `Local: ${meal.place}`].filter(Boolean).join("\n")
                    : "Não fez"
                }
              />
            ))}
          </Section>
        )}

        {frequency.length > 0 && (
          <Section title="Em uma semana comum">
            {frequency.map((row) => (
              <Row key={row.label} label={row.label} value={row.text} />
            ))}
          </Section>
        )}

        {unanswered.length > 0 && (
          <Section title="Sem resposta">
            <Text style={styles.muted}>{unanswered.join(", ")}.</Text>
          </Section>
        )}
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
