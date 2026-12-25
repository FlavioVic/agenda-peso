import { pdf } from "@react-pdf/renderer";
import type { IntakeDocumentInput } from "@/application/ports";
import { printable } from "./printable";
import { IntakeSheet, type Landing, type Turn } from "./sheet";

const readable = (input: IntakeDocumentInput): IntakeDocumentInput =>
  JSON.parse(JSON.stringify(input), (_, value: unknown) => (typeof value === "string" ? printable(value) : value));

/** A primeira folha se lê e a segunda se escreve. Texto que já passou da primeira segue corrido, sem buraco. */
function turnFor({ day, routine, notes }: Landing): Turn {
  if (notes === 1 || day > 1) return null;
  return routine === 1 ? "topics" : "routine";
}

export async function renderIntake(input: IntakeDocumentInput): Promise<Uint8Array> {
  const content = readable(input);
  const landing: Landing = { day: 1, routine: 1, notes: 1 };
  const draw = (turn: Turn) =>
    pdf(<IntakeSheet {...content} turn={turn} onLand={(part, page) => (landing[part] = page)} />).toBlob();
  const running = await draw(null);
  const turn = turnFor(landing);
  const best = turn === null ? running : await draw(turn);
  return new Uint8Array(await best.arrayBuffer());
}
