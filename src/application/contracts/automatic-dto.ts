import type { PatientNoticeKind } from "@/domain/notices/types";
import type { Instant } from "@/domain/scheduling/types";
import type { NoticeView } from "./staff-dto";

/** O que o assistente manda no endereço quando pede para ser ligado. */
export interface ConnectorRequest {
  clientId: string;
  redirectUri: string;
  codeChallenge: string;
  state: string | null;
}

export interface ConnectorView {
  /** Como ele se apresenta. Qualquer um escreve o nome que quiser: quem diz a verdade é `host`. */
  name: string;
  host: string;
}

export interface SendingView {
  /** `manual`: a mensagem fica pronta e uma pessoa aperta enviar. `simulated`: vitrine, nada sai de verdade. */
  mode: "manual" | "automatic" | "simulated";
  /** Dos últimos dias, da mais nova para a mais velha. Vazio no modo manual. */
  sent: { id: string; kind: PatientNoticeKind; sentAt: Instant; appointment: NoticeView["appointment"] }[];
}
