import type { Minutes } from "@/domain/scheduling/types";
import { tryAgainAt } from "./system";

export const signIn = {
  title: "Entrar",
  password: "Senha",
  show: { word: "Mostrar", name: "Mostrar a senha" },
  hide: { word: "Esconder", name: "Esconder a senha" },
  trustDevice: "Este aparelho é só meu",
  submit: "Entrar",
  submitting: "Entrando",
  forgot: "Esqueceu a senha? Peça uma nova a quem cuida do sistema.",

  code: {
    title: "Qual é o código?",
    label: "Os 6 números do aplicativo",
    useRecovery: "Usar um código de recuperação",
    useApp: "Usar o código do aplicativo",
    recovery: "Código de recuperação",
    recoveryHint: "Cada um serve uma vez só.",
  },

  errors: {
    wrong: "Senha errada. Toque em Mostrar e confira.",
    /** O contrato tem um código só; quem sabe em que passo está é a tela. */
    wrongCode: "Esse código não serviu. Espere o próximo e tente de novo.",
    wrongRecovery: "Esse código não serviu ou já foi usado. Tente outro.",
    locked: (until: Minutes | null) => `Foram muitas tentativas. ${tryAgainAt(until)}.`,
  },
};
