import type { Responsible } from "@/application/contracts";
import type { Practice } from "@/domain/scheduling/types";

/** Quem responde pelos dados, como aparece na tela de marcar e no texto do aceite. */
export const responsibleOf = ({ professionalName, professionalCrn, privacyContact, city }: Practice): Responsible => ({
  professionalName,
  professionalCrn,
  privacyContact,
  city,
});
