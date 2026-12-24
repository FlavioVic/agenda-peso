import { pdf } from "@react-pdf/renderer";
import type { IntakeDocumentInput } from "@/application/ports";
import { printable } from "./printable";
import { IntakeSheet } from "./sheet";

const readable = (input: IntakeDocumentInput): IntakeDocumentInput =>
  JSON.parse(JSON.stringify(input), (_, value: unknown) => (typeof value === "string" ? printable(value) : value));

export async function renderIntake(input: IntakeDocumentInput): Promise<Uint8Array> {
  const content = readable(input);
  let dayPage = 1;
  const draw = (keepTogether: boolean) =>
    pdf(<IntakeSheet {...content} keepTogether={keepTogether} onDayPage={(page) => (dayPage = page)} />).toBlob();
  const file = await draw(true);
  // Texto longo já passou da primeira folha: levar o dia comum inteiro para a seguinte deixaria um buraco.
  const best = dayPage > 2 ? await draw(false) : file;
  return new Uint8Array(await best.arrayBuffer());
}
