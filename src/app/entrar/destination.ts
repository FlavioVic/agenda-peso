import { z } from "zod";

/** O link do e-mail aponta para uma consulta. Só um id válido entra no endereço: nada de redirecionar para fora. */
export function agendaPath(appointmentId: unknown): string {
  const id = z.uuid().safeParse(appointmentId);
  return id.success ? `/agenda/consultas/${id.data}` : "/agenda";
}
