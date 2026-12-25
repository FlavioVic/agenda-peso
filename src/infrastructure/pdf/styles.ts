import { StyleSheet } from "@react-pdf/renderer";
import { PAPER, WEIGHT } from "@/design/tokens";
import { brandFont } from "./fonts";

/** Em pontos. A margem de dentro é a maior, por causa do furo da pasta. */
export const MARGIN = { top: 40, right: 44, bottom: 58, left: 54 };
/** Três colunas em toda a folha: o assunto, a pergunta e a resposta. */
export const COLUMN = { subject: 82, question: 166 };
/**
 * O corpo do texto. Não vai na página: o motor multiplica de novo a altura herdada em cada texto calculado por
 * folha, e o rodapé saía do papel. As duas medidas andam juntas porque a altura é calculada sobre a letra daqui.
 */
export const BODY = { fontSize: 10.5, lineHeight: 1.32 };
/** Entre as linhas de escrever: 8,5 mm, como no caderno. */
export const RULING = 24;

export const styles = StyleSheet.create({
  page: {
    paddingTop: MARGIN.top,
    paddingRight: MARGIN.right,
    paddingBottom: MARGIN.bottom,
    paddingLeft: MARGIN.left,
    fontFamily: brandFont(),
    color: PAPER.ink,
  },
  row: { flexDirection: "row" },
  /** Solta da altura da resposta: esticada, ela ia junto para a folha seguinte quando a resposta se partia. */
  question: { width: COLUMN.question, alignSelf: "flex-start", paddingRight: 8, color: PAPER.inkSoft },
  answer: { flex: 1 },
  quiet: { color: PAPER.inkQuiet },
  strong: { fontWeight: WEIGHT.chosen },
});
