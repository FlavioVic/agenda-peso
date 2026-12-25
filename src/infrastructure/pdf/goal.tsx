import { StyleSheet, Text } from "@react-pdf/renderer";
import { WEIGHT } from "@/design/tokens";
import { lowerFirst } from "@/domain/intake/display";
import { FIELDS } from "@/domain/intake/fields";
import type { ReportRow, ReportSection } from "@/domain/intake/types";
import { withoutWidow } from "./answer";
import { Line, Part, subjectOf } from "./line";
import { Unanswered } from "./sections";
import { BODY } from "./styles";

/** Até aqui, vai em letra grande. Mais que isso, a letra grande atrapalha a leitura. */
const SPOKEN_LENGTH = 220;
const LARGE = 15;

const local = StyleSheet.create({
  large: { fontSize: LARGE, lineHeight: 1.24 },
  goals: { fontWeight: WEIGHT.chosen },
  message: { fontWeight: WEIGHT.question },
});

/** "Cuidar da saúde e outro", e embaixo "Outro objetivo": aqui é uma frase só, e o que a pessoa escreveu vai entre aspas. */
function joinOther(rows: ReportRow[]): ReportRow[] {
  const other = rows.find(({ fieldId }) => fieldId === "otherGoal")?.value;
  const goals = rows.find(({ fieldId }) => fieldId === "goals")?.value;
  const option = FIELDS.goals.options.other;
  if (!other || !goals?.toLowerCase().endsWith(option.toLowerCase())) return rows;
  const chosen = goals.slice(0, -option.length);
  const joined = chosen === "" ? `“${other}”` : `${chosen}“${lowerFirst(other)}”`;
  return rows
    .filter(({ fieldId }) => fieldId !== "otherGoal")
    .map((row) => (row.fieldId === "goals" ? { ...row, value: joined } : row));
}

interface GoalProps {
  section: ReportSection;
  /** Logo abaixo da tarja, o fio sobra. */
  unruled: boolean;
}

/** O que a pessoa quer e o que ela disse, com as palavras dela, antes de qualquer medida. */
export function Goal({ section: { rows, unanswered }, unruled }: GoalProps) {
  return (
    <>
      {joinOther(rows).map(({ fieldId, label, value }, index) => {
        const text = value ?? "";
        const isLarge = text.length <= SPOKEN_LENGTH;
        const subject = subjectOf(label);
        return (
          <Part key={fieldId} subject={subject}>
            <Line
              subject={subject}
              longest={text}
              size={isLarge ? LARGE : BODY.fontSize}
              unruled={unruled || index > 0}
            >
              <Text
                orphans={3}
                widows={3}
                style={[
                  isLarge ? local.large : {},
                  fieldId === "message" ? (isLarge ? local.message : {}) : local.goals,
                ]}
              >
                {withoutWidow(fieldId === "message" ? `“${text}”` : text)}
              </Text>
            </Line>
          </Part>
        );
      })}
      <Unanswered labels={unanswered} subject={undefined} />
    </>
  );
}
