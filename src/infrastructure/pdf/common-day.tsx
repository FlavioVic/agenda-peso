import { Circle, Path, StyleSheet, Svg, Text, View } from "@react-pdf/renderer";
import { PAPER } from "@/design/tokens";
import type { ReportSection } from "@/domain/intake/types";
import { Answer } from "./answer";
import { Line, Part, subjectOf } from "./line";
import { Unanswered } from "./sections";
import { COLUMN, styles } from "./styles";

const RADIUS = 5.5;
const BOX = 2 * RADIUS + 2;
const half = (side: 0 | 1) => `M0 ${-RADIUS}A${RADIUS} ${RADIUS} 0 0 ${side} 0 ${RADIUS}Z`;

/** Quanto do disco está na luz: a metade da manhã, o meio-dia inteiro, a outra metade à tarde e nada à noite. */
const LIGHT: Record<string, string> = {
  morning: half(0),
  lunch: half(0) + half(1),
  afternoon: half(1),
};

const local = StyleSheet.create({
  moment: { minHeight: 23 },
  disc: { position: "absolute", left: 0, top: 1, width: BOX, height: BOX },
  thread: {
    position: "absolute",
    left: BOX / 2 - 0.4,
    top: 8,
    bottom: -14,
    width: 0.8,
    backgroundColor: PAPER.hairline,
  },
  label: { width: COLUMN.question, paddingLeft: 23, paddingRight: 8, fontSize: 10.5, color: PAPER.inkSoft },
});

function Disc({ moment }: { moment: string }) {
  const light = LIGHT[moment];
  return (
    <Svg viewBox={`${-BOX / 2} ${-BOX / 2} ${BOX} ${BOX}`} style={local.disc}>
      <Circle cx={0} cy={0} r={RADIUS} fill={light ? PAPER.ground : PAPER.ink} />
      {light && <Path d={light} fill={PAPER.mark} />}
      <Circle cx={0} cy={0} r={RADIUS} fill="none" stroke={light ? PAPER.mark : PAPER.ink} strokeWidth={1.2} />
    </Svg>
  );
}

interface CommonDayProps {
  section: ReportSection;
  keepTogether: boolean;
  onPage: (page: number) => void;
}

/** Os quatro momentos, na ordem do dia, num fio só. */
export function CommonDay({ section: { title, rows, unanswered }, keepTogether, onPage }: CommonDayProps) {
  const subject = subjectOf(title);
  return (
    <>
      <View
        minPresenceAhead={keepTogether ? 5_000 : 0}
        render={({ pageNumber }) => {
          onPage(pageNumber);
          return null;
        }}
      />
      <Part subject={subject}>
        {rows.map(({ fieldId, label, value }, index) => (
          <Line key={fieldId} subject={index === 0 ? subject : undefined} longest={value ?? ""}>
            <View style={[styles.row, local.moment]}>
              {index < rows.length - 1 && <View style={local.thread} />}
              <Disc moment={fieldId} />
              <Text style={local.label}>{label}</Text>
              <Answer fieldId={fieldId} value={value} />
            </View>
          </Line>
        ))}
        <Unanswered labels={unanswered} subject={rows.length === 0 ? subject : undefined} />
      </Part>
    </>
  );
}
