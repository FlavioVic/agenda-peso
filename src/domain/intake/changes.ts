import { displayAnswer } from "./display";
import { FIELD_IDS, FIELDS } from "./fields";
import type { Answers, AnswerValue, ReportChange } from "./types";

/** A ordem em que a pessoa marcou as opções não é diferença. */
const comparable = (value: AnswerValue = []) => [value].flat().sort().join();

/** O que mudou de uma versão para outra, na ordem das telas. */
export const compareAnswers = (before: Answers, after: Answers): ReportChange[] =>
  FIELD_IDS.filter((id) => comparable(before[id]) !== comparable(after[id])).map((id) => ({
    fieldId: id,
    label: FIELDS[id].label,
    before: displayAnswer(id, before),
    after: displayAnswer(id, after),
  }));
