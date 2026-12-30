import type { Practice, Slot } from "@/domain/scheduling/types";
import { longDay } from "./format";
import { intake } from "./intake";

/** Muda junto com o texto, sempre: quem aceitou o antigo precisa ler o novo. Um teste compara os dois. */
export const CONSENT_VERSION = "2026-12-29";
/** A primeira versão que conta da IA. Resposta de quem aceitou outra não vai para ela. */
export const AI_CONSENT_SINCE = "2026-12-29";

/** Quem responde pelos dados. O mesmo `Responsible` do contrato. */
type Responsible = Pick<Practice, "professionalName" | "professionalCrn" | "privacyContact" | "city">;

export const consent = {
  title: "Podemos usar suas respostas?",
  /** Para ninguém responder no link de outra pessoa. */
  forWhom: ({ patientFirstName, day }: Pick<Slot, "day"> & { patientFirstName: string }) =>
    `Consulta de ${patientFirstName}, ${longDay(day)}`,
  readAll: "Ler tudo",
  readLess: "Fechar",
  accept: "Aceito",
  accepting: "Guardando",
  decline: "Agora não",
  fullTitle: "Como usamos seus dados",
  errors: {
    stale_version: "Este texto mudou agora há pouco. Leia de novo antes de aceitar.",
    closed: "As perguntas fecharam: a consulta já começou ou foi cancelada. Veja como ela está.",
  },
};

const { reader, purpose, kept, howLong, otherwise, optional, booked, adult } = intake.consent;

/** O que aparece sem abrir nada, na ordem da tela. A última é a linha em cima do botão. */
export const shortConsent = ({ professionalName, professionalCrn }: Responsible) => [
  `${reader} ${professionalName}, ${professionalCrn}, ${purpose}`,
  `${kept} ${howLong} ${otherwise}`,
  `${optional} ${booked}`,
  adult,
];

export interface ConsentSection {
  title: string;
  body: string;
}

export const fullConsent = ({
  professionalName,
  professionalCrn,
  privacyContact,
  city,
}: Responsible): ConsentSection[] => [
  {
    title: "Quem cuida dos seus dados.",
    body: `${professionalName}, nutricionista, ${professionalCrn}, em ${city}. Para corrigir, desistir ou pedir cópia, fale com ${privacyContact}.`,
  },
  {
    title: "O que guardamos.",
    body: "Nome e WhatsApp, para marcar e avisar. Dia, hora e tipo da consulta. As respostas que você der: data de nascimento, sexo ao nascer, gestação, saúde, remédios, alergias, alimentação, sono, atividade física e, na consulta on-line, peso e altura. Depois, as medidas e anotações da consulta. Quando você aceitou este texto.",
  },
  {
    title: "Para quê.",
    body: "Marcar, preparar e fazer a sua consulta, e cumprir as regras da profissão. Para mais nada: nem propaganda, nem venda, nem decisão automática sobre você. O resumo da inteligência artificial é só apoio de leitura, e quem decide é uma pessoa.",
  },
  {
    title: "Quem mais tem contato com os dados.",
    body: `A empresa que hospeda o sistema e quem faz a manutenção trabalham para ${professionalName} e não podem usar seus dados para outra coisa. As mensagens vão pelo WhatsApp, com seu primeiro nome, dia, hora e link, sem as suas respostas. Um programa de inteligência artificial, de uma empresa de fora do Brasil, pode resumir as suas respostas para quem vai atender você. Seu nome e seu WhatsApp não vão junto, mas o que você escrever com as suas palavras vai. Fora isso, só com a sua autorização ou por ordem da Justiça.`,
  },
  {
    title: "Como protegemos.",
    body: "Suas respostas, medidas e anotações ficam cifradas no banco de dados. Nome e WhatsApp não ficam cifrados, porque a agenda precisa deles. Cada vez que o consultório abre as suas respostas pelo sistema, isso fica registrado. Se um vazamento puder prejudicar você, avisaremos.",
  },
  {
    title: "O seu link.",
    body: "Quem tiver o link vê o dia e a hora da consulta e pode remarcar ou cancelar. Para ver as respostas em outro celular ou computador, precisa digitar os quatro últimos números do seu WhatsApp, e quem é próximo de você pode saber quais são. Se mandou para a pessoa errada, troque o link na página da consulta ou peça outro.",
  },
  {
    title: "Por quanto tempo.",
    body: "Se a consulta acontecer, as respostas passam a fazer parte do prontuário, que precisa ser guardado por pelo menos 20 anos depois do último registro e pode ficar por mais tempo. Se ela não acontecer, apagamos as respostas 30 dias depois da data marcada, assim que o consultório registrar que ela não aconteceu. O que você começou e não enviou é apagado 7 dias depois da data da consulta. Cópias de segurança somem em até 35 dias depois disso.",
  },
  {
    title: "O que você pode pedir.",
    body: "Ver tudo o que temos sobre você, receber uma cópia, corrigir, saber com quem dividimos, desistir deste aceite e pedir para apagar. Respondemos em até 15 dias. Desistir não apaga o que já virou prontuário, mas explicamos o motivo. Você também pode reclamar na Autoridade Nacional de Proteção de Dados.",
  },
  {
    title: "Se você não aceitar.",
    body: "A consulta continua marcada e a conversa acontece na hora. Você também pode deixar perguntas para a consulta; só as marcadas como necessárias precisam de resposta para enviar.",
  },
  {
    title: "Menores de 18 anos.",
    body: "Quem aceita e responde é o pai, a mãe ou o responsável, e pedimos o nome dessa pessoa.",
  },
  {
    title: "Consulta on-line.",
    body: "A chamada não é gravada.",
  },
];

export const consentFootnote = "Texto de 29 de dezembro de 2026. Se ele mudar, pedimos que você aceite de novo.";

/** O que a pessoa leu, numa linha de texto por parágrafo. É disto que se guarda o resumo criptográfico. */
export const consentText = (responsible: Responsible) =>
  [
    ...shortConsent(responsible),
    ...fullConsent(responsible).map(({ title, body }) => `${title} ${body}`),
    consentFootnote,
  ].join("\n");
