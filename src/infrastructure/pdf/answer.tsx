import { Text } from "@react-pdf/renderer";
import { pdf } from "@/content/pdf";
import { styles } from "./styles";

/** A última palavra, quando curta, leva a anterior junto: "pele" sozinha numa linha parece outra resposta. */
export const withoutWidow = (text: string) => text.replace(/ (\S{1,8})$/, "\u00A0$1");

export function Answer({ value }: { value: string | null }) {
  if (value === null) return <Text style={[styles.answer, styles.quiet]}>{pdf.notAnswered}</Text>;
  return (
    <Text style={styles.answer} orphans={3} widows={3}>
      {withoutWidow(value)}
    </Text>
  );
}
