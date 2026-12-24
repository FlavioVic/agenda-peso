import type { IntakeDocument } from "@/application/ports";

/** O motor do PDF pesa mais que uma tela inteira: só vem quando alguém pede o arquivo. */
export const intakeDocument: IntakeDocument = {
  render: async (input) => (await import("./render")).renderIntake(input),
};
