import type { PersonId } from "./people";

/** Os dois jeitos de entrar no consultório fictício. São públicos: abrem só dado inventado. */
export const DEMO_ACCESS = {
  patient: {
    person: "helena" satisfies PersonId as PersonId,
    /** O que vem depois do # no link privado. */
    token: "helena-abre-a-propria-consulta-por-aqui-000",
    lastFourDigits: "0001",
  },
  staff: { password: "uma mesa perto da janela" },
} as const;
