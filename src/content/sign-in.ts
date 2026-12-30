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
  forgot: "Esqueci a senha",
  /** Site aberto a visitas: a senha é uma só, e ninguém a troca. */
  forgotShared: "Esqueceu a senha? Peça de novo a quem mandou o link.",

  /** O consultório acabou de ser instalado. */
  first: {
    title: "Crie a sua senha",
    hint: "É a primeira vez que alguém entra aqui.",
    setupCode: "Código de instalação",
    password: "Senha",
    next: "Continuar",
    who: "Quem atende aqui?",
    whoHint: "É o que o paciente lê antes de marcar.",
    contactHint: "Para quem quiser ver ou apagar os próprios dados.",
    submit: "Abrir o consultório",
    submitting: "Abrindo",
    missing: {
      setupCode: "Digite o código que veio com a instalação.",
      password: "Escreva uma senha.",
      professionalName: "Escreva o seu nome.",
      professionalCrn: "Escreva o seu CRN.",
      city: "Escreva a cidade.",
      privacyContact: "Escreva um e-mail ou telefone.",
    },
    errors: {
      wrong: "Esse código não serviu. Confira com quem instalou o sistema.",
      weak: "Use pelo menos 15 letras, sem repetir a mesma 4 vezes e sem o nome do sistema.",
      invalid: "Confira este campo.",
      locked: (until: Minutes | null) => `Foram muitas tentativas. ${tryAgainAt(until)}.`,
    },
  },

  recover: {
    title: "Troque a senha",
    hint: "Use um dos códigos que você guardou.",
    code: "Código de recuperação",
    next: "Senha nova",
    nextHint: "Pelo menos 15 letras. Uma frase é fácil de lembrar.",
    app: "Os 6 números do aplicativo",
    submit: "Trocar e entrar",
    submitting: "Trocando",
    back: "Voltar",
    noCodes: "Sem os códigos? Peça uma senha nova a quem cuida do sistema.",
    errors: {
      wrong: "Esse código não serviu ou já foi usado. Tente outro.",
      wrongApp: "Esse código não serviu. Espere o próximo e tente de novo.",
      weak: "Use pelo menos 15 letras, sem repetir a mesma 4 vezes e sem o nome do sistema.",
      locked: (until: Minutes | null) => `Foram muitas tentativas. ${tryAgainAt(until)}.`,
    },
  },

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
