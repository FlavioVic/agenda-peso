import { Circle, Path, StyleSheet, Svg, Text, View } from "@react-pdf/renderer";
import { PAPER } from "@/design/tokens";
import type { ReportRow, ReportSection } from "@/domain/intake/types";
import { Answer, withoutWidow } from "./answer";
import { Line, Part, subjectOf } from "./line";
import { Unanswered } from "./sections";
import { COLUMN, MARGIN, styles } from "./styles";

const A4_WIDTH = 595;
const MOMENTS = 4;
const STEP = (A4_WIDTH - MARGIN.left - MARGIN.right) / MOMENTS;
/** Mais que isso numa coluna estreita vira uma tira: aí os momentos vão um embaixo do outro. */
const COLUMN_TEXT = 130;
const COLUMN_LINES = 5;
const fitsColumn = (text: string) => text.length <= COLUMN_TEXT && text.split("\n").length <= COLUMN_LINES;

const RADIUS = 7;
const BOX = 2 * RADIUS + 2;
const half = (side: 0 | 1) => `M0 ${-RADIUS}A${RADIUS} ${RADIUS} 0 0 ${side} 0 ${RADIUS}Z`;

/** Quanto do disco está na luz: a metade da manhã, o meio-dia inteiro, a outra metade à tarde e nada à noite. */
const LIGHT: Record<string, string> = {
  morning: half(0),
  lunch: half(0) + half(1),
  afternoon: half(1),
};

const local = StyleSheet.create({
  across: { flexDirection: "row", paddingTop: 24 },
  column: { width: STEP, paddingRight: 14 },
  acrossThread: { position: "absolute", left: BOX, right: 0, top: BOX / 2 - 0.4, height: 0.8 },
  label: { marginTop: 7, marginBottom: 1, color: PAPER.inkSoft },
  meal: { fontSize: 11.5, lineHeight: 1.3 },

  down: { minHeight: 23 },
  downDisc: { position: "absolute", left: 0, top: -1 },
  downThread: { position: "absolute", left: BOX / 2 - 0.4, top: 8, bottom: -14, width: 0.8 },
  downLabel: {
    width: COLUMN.question,
    alignSelf: "flex-start",
    paddingLeft: 26,
    paddingRight: 8,
    color: PAPER.inkSoft,
  },
  thread: { backgroundColor: PAPER.hairline },
});

function Disc({ moment }: { moment: string }) {
  const light = LIGHT[moment];
  return (
    <Svg viewBox={`${-BOX / 2} ${-BOX / 2} ${BOX} ${BOX}`} style={{ width: BOX, height: BOX }}>
      <Circle cx={0} cy={0} r={RADIUS} fill={light ? PAPER.ground : PAPER.ink} />
      {light && <Path d={light} fill={PAPER.mark} />}
      <Circle cx={0} cy={0} r={RADIUS} fill="none" stroke={light ? PAPER.mark : PAPER.ink} strokeWidth={1.2} />
    </Svg>
  );
}

const Across = ({ rows }: { rows: ReportRow[] }) => (
  <View style={local.across}>
    {rows.map(({ fieldId, label, value }, index) => (
      <View key={fieldId} style={local.column}>
        {index < rows.length - 1 && <View style={[local.acrossThread, local.thread]} />}
        <Disc moment={fieldId} />
        <Text style={local.label}>{label}</Text>
        <Text style={local.meal}>{withoutWidow(value ?? "")}</Text>
      </View>
    ))}
  </View>
);

const Down = ({ row: { fieldId, label, value }, isLast }: { row: ReportRow; isLast: boolean }) => (
  <View style={[styles.row, local.down]}>
    {!isLast && <View style={[local.downThread, local.thread]} />}
    <View style={local.downLabel}>
      <View style={local.downDisc}>
        <Disc moment={fieldId} />
      </View>
      <Text>{label}</Text>
    </View>
    <Answer value={value} />
  </View>
);

/** Os quatro momentos num fio só, da manhã à noite, como o dia anda. */
export function CommonDay({ section: { title, rows, unanswered } }: { section: ReportSection }) {
  const subject = subjectOf(title);
  const isShort = rows.every(({ value }) => fitsColumn(value ?? ""));
  return (
    <Part subject={subject}>
      {isShort && rows.length > 0 ? (
        <Line subject={subject} wide>
          <Across rows={rows} />
        </Line>
      ) : (
        rows.map((row, index) => (
          <Line key={row.fieldId} subject={index === 0 ? subject : undefined} longest={row.value ?? ""}>
            <Down row={row} isLast={index === rows.length - 1} />
          </Line>
        ))
      )}
      <Unanswered labels={unanswered} subject={rows.length === 0 ? subject : undefined} />
    </Part>
  );
}
