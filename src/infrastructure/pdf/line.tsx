import { StyleSheet, Text, View } from "@react-pdf/renderer";
import type { ReactNode } from "react";
import { PAPER, WEIGHT } from "@/design/tokens";
import { BODY, COLUMN } from "./styles";

const LINE_LENGTH = 52;
const LONGEST_BLOCK = 10;
const OPENING = 9;
const NEXT = 4;
/** Uma linha que se parte leva pelo menos três linhas de resposta: menos que isso, o rótulo ficava só no pé da folha. */
const FOOTHOLD = 2 * OPENING + 3 * BODY.fontSize * BODY.lineHeight;

/** Quantas linhas um texto ocupa na coluna da resposta, por alto. */
const linesOf = (text: string) =>
  text.split("\n").reduce((total, line) => total + Math.max(1, Math.ceil(line.length / LINE_LENGTH)), 0);

const local = StyleSheet.create({
  line: { paddingTop: NEXT, paddingLeft: COLUMN.subject, ...BODY },
  opening: { marginTop: 9, paddingTop: OPENING, borderTopWidth: 0.6, borderTopColor: PAPER.hairline },
  unruled: { marginTop: 0, borderTopWidth: 0 },
  wide: { paddingLeft: 0 },
  subject: {
    position: "absolute",
    left: 0,
    width: COLUMN.subject - 6,
    fontSize: BODY.fontSize,
    fontWeight: WEIGHT.chosen,
  },
  breath: { flexGrow: 1, maxHeight: 34 },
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
        style={[local.subject, { top: NEXT }]}
        render={({ pageNumber }) => (subject.hasBegunBefore(pageNumber) ? subject.title : "")}
      />
      {children}
    </View>
  );
}

/** A folga da folha: o que sobra em branco no pé se reparte entre as partes, até um limite. */
export const Breath = () => <View style={local.breath} />;

interface LineProps {
  /** Só na primeira linha de cada parte. Vai na mesma peça que a resposta, então nunca fica só no pé da folha. */
  subject?: Subject | undefined;
  /** O texto mais comprido da linha: passando muito, ela pode se partir entre duas folhas. */
  longest?: string;
  /** O tamanho da letra da primeira linha: o assunto, que é menor, desce até a mesma linha de base. */
  size?: number;
  /** A resposta ocupa a folha de margem a margem, com o assunto em cima. */
  wide?: boolean;
  /** Sem fio em cima, quando o que vem antes já separa ou quando as duas partes são uma conversa só. */
  unruled?: boolean;
  children: ReactNode;
}

export function Line({
  subject,
  longest = "",
  size = BODY.fontSize,
  wide = false,
  unruled = false,
  children,
}: LineProps) {
  const top = OPENING + (size - BODY.fontSize) * 1.02;
  const canSplit = linesOf(longest) > LONGEST_BLOCK;
  return (
    <>
      {canSplit && <View minPresenceAhead={FOOTHOLD} />}
      <View
        wrap={canSplit}
        style={[local.line, subject ? local.opening : {}, unruled ? local.unruled : {}, wide ? local.wide : {}]}
      >
        {subject && <View render={({ pageNumber }) => (subject.begin(pageNumber), null)} />}
        {subject && <Text style={[local.subject, { top }]}>{subject.title}</Text>}
        {children}
      </View>
    </>
  );
}
