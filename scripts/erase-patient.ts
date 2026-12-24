/**
 * Apaga, sem volta, o que diz quem uma pessoa é e o que ela contou:
 *
 *   npx tsx --env-file-if-exists=.env scripts/erase-patient.ts <id> [--motivo legal_order]
 *
 * O id está no endereço da ficha, no painel. Quem já foi atendido tem prontuário, e a norma manda guardar por pelo
 * menos 20 anos: nesse caso o script recusa. `legal_order` é só para ordem da Justiça.
 */
import { parseArgs } from "node:util";
import { type ErasureOutcome, type ErasureReason, erasePatient } from "@/infrastructure/postgres";
import { asOwner, isId, refuse } from "./practice";

const REFUSALS: Record<Exclude<ErasureOutcome, "erased">, string> = {
  kept_record: "Não apaguei: há prontuário com menos de 20 anos, e a norma manda guardar. O pedido ficou na trilha.",
  unresolved_visit:
    'Não apaguei: uma consulta já passou e ninguém disse se a pessoa veio. Marque "Veio" ou "Faltou" no painel e rode de novo.',
  not_found: "Não há cadastro com esse id, ou ele já foi apagado.",
};

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { motivo: { type: "string", default: "request" } },
});
const [patientId] = positionals;
const isReason = (value: string): value is ErasureReason => value === "request" || value === "legal_order";

if (!patientId || !isReason(values.motivo)) {
  refuse("Use: scripts/erase-patient.ts <id> [--motivo request|legal_order]");
} else if (!isId(patientId)) {
  refuse("Esse id não existe.");
} else {
  const reason = values.motivo;
  await asOwner(async (db) => {
    const outcome = await erasePatient(db, patientId, reason);
    if (outcome !== "erased") return refuse(REFUSALS[outcome]);
    console.log("Apagado. As cópias de segurança antigas ainda trazem os dados até vencerem.");
  });
}
