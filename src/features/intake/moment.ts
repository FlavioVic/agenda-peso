/** O que só vale enquanto esta pergunta está aberta. */
export interface Moment {
  /** Quantas vezes tentou continuar com algo errado. Da primeira em diante, os problemas aparecem. */
  checks: number;
  isLeaving: boolean;
  /** Desistiu de sair: o foco volta para "Sair". */
  hasStayed: boolean;
  /** Respondeu alguma coisa aqui: sem isso, "Salvo" apareceria à toa em cada pergunta nova. */
  hasAnswered: boolean;
  isSaved: boolean;
  notice: string | null;
  /** Uma resposta abriu outra pergunta, que ainda não apareceu na tela. */
  hasMoreBelow: boolean;
}

export const FRESH: Moment = {
  checks: 0,
  isLeaving: false,
  hasStayed: false,
  hasAnswered: false,
  isSaved: false,
  notice: null,
  hasMoreBelow: false,
};
