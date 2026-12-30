export type Path = `/${string}`;

/** Todos os endereços do produto. Nenhuma tela escreve um à mão. */
export const paths = {
  home: "/",
  booking: "/marcar",
  /** A mesma tela, já em "Retorno": é o link que chama de volta quem já veio. */
  bookReturn: "/marcar/retorno",
  /** Quem junta o token é a porta `Links`. */
  privateLink: "/c",
  appointment: "/consulta",
  reschedule: "/consulta/remarcar",
  calendar: "/consulta/calendario",
  intake: "/anamnese",
  signIn: "/entrar",
  today: "/painel",
  week: "/painel/semana",
  visit: (appointmentId: string): Path => `/painel/consultas/${appointmentId}`,
  /** Um arquivo só, com tudo o que há sobre a pessoa. */
  patientCopy: (id: string): Path => `/painel/pacientes/${id}/copia`,
  intakePdf: (appointmentId: string): Path => `/painel/consultas/${appointmentId}/pdf`,
  patients: "/painel/pacientes",
  patient: (patientId: string): Path => `/painel/pacientes/${patientId}`,
  notices: "/painel/avisos",
  settings: "/painel/ajustes",
  /** Onde um assistente de IA pede para ser ligado. */
  connect: "/painel/conectar",
} as const;
