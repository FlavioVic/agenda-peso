import { StyleSheet, Text, View } from "@react-pdf/renderer";
import type { ReactNode } from "react";
import { PAPER, WEIGHT } from "@/design/tokens";
import { BODY, COLUMN, MARGIN } from "./styles";

const LINE_LENGTH = 52;
const LONGEST_BLOCK = 10;

/** Quantas linhas um texto ocupa na coluna da resposta, por alto. */
const linesOf = (text: string) =>
  text.split("\n").reduce((total, line) => total + Math.max(1, Math.ceil(line.length / LINE_LENGTH)), 0);

const local = StyleSheet.create({
  line: { paddingTop: 5, paddingLeft: COLUMN.subject, ...BODY },
  opening: { marginTop: 12, paddingTop: 10, borderTopWidth: 0.6, borderTopColor: PAPER.hairline },
  subject: {
    position: "absolute",
    left: 0,
    top: 10,
    width: COLUMN.subject - 6,
    fontSize: 10.5,
    fontWeight: WEIGHT.chosen,
  },
  again: { top: 5 },
  /** Encosta na borda da folha: numa pasta fechada, dá para ver quem pede cuidado, mesmo sem cor. */
  tab: { position: "absolute", left: -MARGIN.left, top: 0, bottom: -1, width: 30, backgroundColor: PAPER.ink },
});

/** O assunto de uma parte e a folha em que ela começou, que o motor só sabe na hora de paginar. */
export interface Subject {
  title: string;
  begin: (page: number) => void;
  hasBegunBefore: (page: number) => boolean;
}

/** Um por parte, a cada documento. O React do servidor não tem contexto: quem monta a parte passa o assunto às linhas. */
export function subjectOf(title: string): Subject {
  let first = Infinity;
  return { title, begin: (page) => void (first = page), hasBegunBefore: (page) => page > first };
}

/** Uma parte da folha. Se ela continua na folha seguinte, o assunto é escrito de novo na margem. */
export function Part({ subject, children }: { subject: Subject; children: ReactNode }) {
  return (
    <View>
      <Text
        fixed
        style={[local.subject, local.again]}
        render={({ pageNumber }) => (subject.hasBegunBefore(pageNumber) ? subject.title : "")}
      />
      {children}
    </View>
  );
}

interface LineProps {
  /** Só na primeira linha de cada parte. Vai na mesma peça que a resposta, então nunca fica só no pé da folha. */
  subject?: Subject | undefined;
  /** O texto mais comprido da linha: passando muito, ela pode se partir entre duas folhas. */
  longest?: string;
  tab?: boolean;
  children: ReactNode;
}

export function Line({ subject, longest = "", tab = false, children }: LineProps) {
  return (
    <View wrap={linesOf(longest) > LONGEST_BLOCK} style={[local.line, subject ? local.opening : {}]}>
      {tab && <View style={local.tab} />}
      {subject && <View render={({ pageNumber }) => (subject.begin(pageNumber), null)} />}
      {subject && <Text style={local.subject}>{subject.title}</Text>}
      {children}
    </View>
  );
}
