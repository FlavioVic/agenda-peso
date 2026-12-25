import { StyleSheet, Text, View } from "@react-pdf/renderer";
import { pdf } from "@/content/pdf";
import { PAPER } from "@/design/tokens";
import { lowerFirst } from "@/domain/intake/display";
import { FIELDS } from "@/domain/intake/fields";
import type { ReportChange, ReportTopic } from "@/domain/intake/types";
import { Line, Part, subjectOf } from "./line";
import { BODY, RULING, styles } from "./styles";

/** Mais linhas do que uma folha inteira tem: a sobra é cortada. */
const RULES = Array.from({ length: 32 }, (_, index) => (index + 1) * RULING);

const RULE_COLOR = "#c4c0b8";

const local = StyleSheet.create({
  box: { width: 9, height: 9, marginTop: 2, marginRight: 10, borderWidth: 0.9, borderColor: PAPER.ink },
  /** O ponto de margem embaixo evita que uma sobra de arredondamento empurre a folha inteira para a seguinte. */
  notes: { ...BODY, flexGrow: 4, minHeight: RULING * 4, marginTop: 14, marginBottom: 1, overflow: "hidden" },
  rule: { position: "absolute", left: 0, right: 0, height: 0.5, backgroundColor: RULE_COLOR },
});

/** A lista inteira, com quadradinho para riscar à caneta. O que tem motivo vem antes e pesa mais. */
export function Topics({ topics }: { topics: ReportTopic[] }) {
  const subject = subjectOf(pdf.topics);
  const lines = topics.map(({ id, text, raised }, index) => (
    <Line key={id} subject={index === 0 ? subject : undefined}>
      <View style={styles.row}>
        <View style={local.box} />
        <Text style={[styles.answer, raised ? styles.strong : {}]}>{text}</Text>
      </View>
    </Line>
  ));
  return <Part subject={subject}>{lines}</Part>;
}

/** A opção entra na frase em minúscula. O que a pessoa escreveu vai entre aspas, numa linha só. */
function quoted(fieldId: string, value: string | null) {
  if (value === null) return null;
  const field = Object.entries(FIELDS).find(([id]) => id === fieldId)?.[1];
  return field && "options" in field ? lowerFirst(value) : `“${value.replaceAll("\n", "; ")}”`;
}

export function Changes({ changes }: { changes: ReportChange[] }) {
  const subject = subjectOf(pdf.changes);
  const lines = changes.map(({ fieldId, label, before, after }, index) => {
    const change = pdf.change({ before: quoted(fieldId, before), after: quoted(fieldId, after) });
    return (
      <Line key={fieldId} subject={index === 0 ? subject : undefined} longest={change}>
        <View style={styles.row}>
          <Text style={styles.question}>{label}</Text>
          <Text style={styles.answer}>{change}</Text>
        </View>
      </Line>
    );
  });
  return <Part subject={subject}>{lines}</Part>;
}

/** Ocupa o que sobrar da última folha, como a página de um caderno. */
export function Notes() {
  return (
    <View wrap={false} style={local.notes}>
      <Text style={styles.strong}>{pdf.notes}</Text>
      {RULES.map((top) => (
        <View key={top} style={[local.rule, { top }]} />
      ))}
    </View>
  );
}
