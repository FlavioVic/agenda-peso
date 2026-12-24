import type { IntakeDocument } from "@/application/ports";
import type { Slot } from "@/domain/scheduling/types";

const two = (number: number) => String(number).padStart(2, "0");

/** "anamnese-2027-03-15-1030.pdf". O nome do paciente fica de fora: arquivo baixado aparece em lista que outros veem. */
export const intakeFileName = ({ day, start }: Slot) =>
  `anamnese-${day}-${two(Math.floor(start / 60))}${two(start % 60)}.pdf`;

/** O motor do PDF pesa mais que uma tela inteira: só vem quando alguém pede o arquivo. */
export const intakeDocument: IntakeDocument = {
  render: async (input) => (await import("./render")).renderIntake(input),
};
