import type { Answers, ScreenId } from "./types";

/** Objeto que uma resposta põe na mesa. */
export type TableCell = "goals-1" | "goals-2" | "capsules" | "cup" | "rope" | "clock";

/** `done` é a mesa do fim. */
type TableScreen = ScreenId | "done";

interface Placement {
  screen: TableScreen;
  cell: TableCell;
  when: (answers: Answers) => boolean;
}

const MEALS = ["morning", "lunch", "afternoon", "evening"] as const;

/**
 * Só estas três telas reagem, porque a mesa nunca premia nem pune uma resposta. No fim fica o que se mostraria
 * a uma visita: nunca remédio nem alergia.
 */
const PLACEMENTS: Placement[] = [
  { screen: "goals", cell: "goals-1", when: ({ goals = [] }) => goals.length >= 1 },
  { screen: "goals", cell: "goals-2", when: ({ goals = [] }) => goals.length >= 2 },
  { screen: "medication", cell: "capsules", when: ({ takesMedication }) => takesMedication === "yes" },
  { screen: "done", cell: "cup", when: (answers) => MEALS.some((meal) => answers[meal] !== undefined) },
  { screen: "done", cell: "rope", when: ({ exercises }) => exercises === "yes" },
  { screen: "done", cell: "clock", when: ({ sleep }) => sleep !== undefined },
];

export const tableCells = (screen: TableScreen, answers: Answers): TableCell[] =>
  PLACEMENTS.filter((placement) => placement.screen === screen && placement.when(answers)).map(({ cell }) => cell);
