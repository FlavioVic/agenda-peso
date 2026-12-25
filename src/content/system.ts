import type { Minutes } from "@/domain/scheduling/types";
import { atClock, count } from "./format";

/** O que aparece em qualquer tela, dos dois lados. */
export const system = {
  productName: "Agenda Peso",
  loading: "Abrindo",
  /** Botão que espera e não tem palavra própria. */
  working: "Um instante",
  retry: "Tentar de novo",
  unexpected: "Não deu certo. Tente de novo.",
  offline: "Sem internet. O que está na tela continua aqui.",
  copyByHand: "O navegador não deixou copiar. Selecione o texto e copie.",
  backOnline: "A internet voltou.",
  tooManyRequests: "Foram muitos pedidos seguidos. Espere um minuto e tente de novo.",
  lettersLeft: (left: number) =>
    left < 0
      ? `${left === -1 ? "Passou" : "Passaram"} ${count(-left, "letra", "letras")}. Corte um pouco.`
      : `${left === 1 ? "Cabe" : "Cabem"} mais ${count(left, "letra", "letras")}`,

  notFound: {
    title: "Essa página não existe",
    hint: "O endereço pode ter vindo incompleto.",
    home: "Marcar uma consulta",
  },
  crash: {
    title: "Essa página não abriu",
    hint: "Tente de novo daqui a pouco.",
  },
  /** A porta do link que vai no WhatsApp. O robô que monta a prévia lê a mesma coisa que todo mundo. */
  openingLink: {
    title: "Sua consulta",
    description: "Abra para ver, mudar ou cancelar.",
    loading: "Abrindo sua consulta",
  },
};

/** "Tente de novo às 10h45" ou, sem hora certa, "mais tarde". */
export const tryAgainAt = (time: Minutes | null) => `Tente de novo ${time === null ? "mais tarde" : atClock(time)}`;
