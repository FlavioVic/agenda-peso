import type { Day } from "@/domain/scheduling/types";
import { fullDate, weekday } from "./format";

/** A tela em que a pessoa diz que sim, e a parte dos ajustes que explica como ligar. */
export const connector = {
  title: "Ligar um assistente?",
  asks: (name: string) => `${name} quer usar a sua agenda.`,
  /** O nome cada um escreve como quer. O endereço é o que vale conferir. */
  goesTo: (host: string) => `A resposta vai para ${host}.`,
  onlyIfYou: "Só ligue se foi você quem pediu, agora há pouco, nesse assistente.",
  can: "O que ele vai poder fazer",
  allowed: [
    "Ver nome, dia e hora das consultas",
    "Achar hora livre, marcar, mudar e cancelar",
    "Dizer quem veio e quem faltou",
  ],
  cannot: "Respostas, medidas e anotações continuam só aqui.",
  accept: "Ligar",
  accepting: "Ligando",
  decline: "Agora não",
  errors: { invalid: "Esse pedido não serve mais. Volte ao assistente e tente ligar de novo." },
  unknown: {
    title: "Esse pedido não serve",
    hint: "Volte ao assistente e tente ligar de novo.",
    back: "Ir para hoje",
  },
  settings: {
    heading: "Assistente de IA",
    explain: "Cole este endereço no Claude, em conectores, e peça por lá: ver a semana, marcar, mudar.",
    copy: "Copiar o endereço",
    copied: "Endereço copiado",
  },
};

/** O que o assistente lê para saber o que cada ferramenta faz. Ele escolhe por estas frases. */
export const connectorTools = {
  instructions: (today: Day) =>
    `Agenda de um consultório de nutrição. Hoje é ${weekday(today)}, ${fullDate(today)}, no horário de São Paulo. Antes de marcar, mudar ou cancelar, diga à pessoa o que vai fazer e espere ela concordar. O paciente é avisado sozinho quando o consultório tem envio automático. Respostas de saúde, medidas e anotações não passam por aqui: ficam no painel.`,
  list_appointments: {
    title: "Ver a agenda",
    description:
      "Lista as consultas de um período de até 31 dias, com paciente, hora, situação, se a pessoa já mandou as respostas e se disse que vem.",
  },
  find_free_times: {
    title: "Achar hora livre",
    description: "Lista as horas livres de cada dia para um tipo de consulta, em um período de até 31 dias.",
  },
  find_patients: {
    title: "Achar paciente",
    description:
      "Procura pacientes pelo nome ou pelo telefone. Devolve o id que as outras ferramentas pedem. Do telefone, só o final.",
  },
  book_appointment: {
    title: "Marcar consulta",
    description:
      "Marca uma consulta. Use patientId para quem já tem ficha, ou name e phone para quem é novo. Procure antes para não criar ficha repetida.",
  },
  reschedule_appointment: {
    title: "Mudar a hora",
    description:
      "Leva uma consulta para outro dia ou outra hora. As respostas e o link do paciente continuam os mesmos.",
  },
  set_appointment_status: {
    title: "Cancelar ou dizer se veio",
    description:
      "Muda a situação: cancelled cancela e não tem volta, completed diz que a pessoa veio, no_show que faltou, e confirmed desfaz um engano nas duas últimas.",
  },
  list_messages: {
    title: "Ver os avisos",
    description: "Lista as mensagens que ainda vão para os pacientes e as que já foram nos últimos dias.",
  },
  done: "Feito.",
  errors: {
    slot_taken: "Já tem consulta nessa hora. Escolha outra.",
    past_midnight: "A consulta passaria da meia-noite. Escolha uma hora mais cedo.",
    invalid_name: "Confira o nome: precisa de nome e sobrenome.",
    invalid_phone: "Confira o telefone: DDD e número, como 11 91234-5678.",
    not_found: "Isso não existe na agenda. Procure de novo.",
    too_late: "Já passou da hora de fazer isso. Veja como a consulta está.",
    too_early: "A consulta ainda não começou. Espere a hora dela.",
    choose_patient: "Escolha um: patientId, ou name e phone.",
    too_many_requests: "Foram muitos pedidos. Espere um minuto e tente de novo.",
    unexpected: "Não deu certo. Tente de novo daqui a pouco.",
  },
};
