import type { Repositories } from "@/application/ports";
import { id as idSchema } from "./schemas";

/*
 * Id de outro consultório, torto ou inventado: os três respondem igual, "não existe". O torto precisa parar aqui,
 * porque o Postgres lança quando compara um UUID com outra coisa.
 */

const isId = (id: unknown) => idSchema.safeParse(id).success;

export const findVisit = async ({ appointments }: Pick<Repositories, "appointments">, id: string) =>
  isId(id) ? appointments.find(id) : null;

export const findPatient = async ({ patients }: Pick<Repositories, "patients">, id: string) =>
  isId(id) ? patients.find(id) : null;
