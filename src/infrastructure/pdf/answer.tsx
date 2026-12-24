import { StyleSheet, Text } from "@react-pdf/renderer";
import { pdf } from "@/content/pdf";
import { WEIGHT } from "@/design/tokens";
import { styles } from "./styles";

/** Até aqui, o recado vai em letra grande: é a voz da pessoa. */
const SPOKEN_LENGTH = 220;

const local = StyleSheet.create({
  plain: {},
  goals: { fontSize: 12.5, lineHeight: 1.25, fontWeight: WEIGHT.chosen },
  message: { fontSize: 13, lineHeight: 1.3, fontWeight: WEIGHT.question },
});

/** A última palavra, quando curta, leva a anterior junto: "pele" sozinha numa linha parece outra resposta. */
const withoutWidow = (text: string) => text.replace(/ (\S{1,8})$/, "\u00A0$1");

interface AnswerProps {
  fieldId: string;
  value: string | null;
}

export function Answer({ fieldId, value }: AnswerProps) {
  if (value === null) return <Text style={[styles.answer, styles.quiet]}>{pdf.notAnswered}</Text>;
  const isMessage = fieldId === "message";
  const isSpoken = isMessage && value.length <= SPOKEN_LENGTH;
  const look = fieldId === "goals" ? local.goals : isSpoken ? local.message : local.plain;
  return (
    <Text style={[styles.answer, look]} orphans={3} widows={3}>
      {withoutWidow(isMessage ? `“${value}”` : value)}
    </Text>
  );
}
