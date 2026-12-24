import type { Repositories } from "@/application/ports";
import { id as idSchema } from "./schemas";

/*
 * Id de outro consultório, torto ou inventado: os três respondem igual, "não existe". O torto precisa parar aqui,
 * porque o Postgres lança quando compara um UUID com outra coisa.
 */

const isId = (id: unknown) => idSchema.safeParse(id).success;

export const findVisit = async ({ appointments }: Pick<Repositories, "appointments">, id: string) =>
  isId(id) ? appointments.find(id) : null;

/**
 * Para mudar. De quem pediu para ser apagado, a consulta antiga ainda abre, porque a agenda precisa continuar inteira,
 * mas não volta a valer, não ganha link e não recebe texto novo.
 */
export async function findVisitToChange(repositories: Pick<Repositories, "appointments" | "patients">, id: string) {
  const visit = await findVisit(repositories, id);
  return visit && (await repositories.patients.find(visit.patient.id)) ? visit : null;
}

export const findPatient = async ({ patients }: Pick<Repositories, "patients">, id: string) =>
  isId(id) ? patients.find(id) : null;
