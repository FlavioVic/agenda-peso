import type { StaffGateway } from "@/application/contracts";
import type { Dependencies, StaffSession, StaffSessionRecord } from "@/application/ports";
import { type AccessPolicy, requireStaff } from "./sessions";

/** Estes conferem a própria entrada, porque alguns valem antes dela ou sem o segundo fator. */
export type AccessGateway = Pick<
  StaffGateway,
  | "signIn"
  | "firstAccess"
  | "signOut"
  | "security"
  | "beginTotp"
  | "confirmTotp"
  | "disableTotp"
  | "endSession"
  | "endOtherSessions"
  | "changePassword"
  | "createRecoveryCodes"
  | "recoverPassword"
  | "connectorRequest"
  | "allowConnector"
>;
/** Todo o resto do painel. */
export type GuardedGateway = Omit<StaffGateway, keyof AccessGateway>;

/** Método novo no contrato não compila até entrar aqui ou em `AccessGateway`: esquecer não abre porta. */
const GUARDED: Record<keyof GuardedGateway, true> = {
  today: true,
  week: true,
  visit: true,
  freeSlots: true,
  createAppointment: true,
  reschedule: true,
  setStatus: true,
  renewPrivateLink: true,
  previewBlock: true,
  createBlock: true,
  removeBlock: true,
  settings: true,
  previewSettings: true,
  saveSettings: true,
  patients: true,
  patient: true,
  updatePatient: true,
  erasePatient: true,
  inviteBack: true,
  joinPatients: true,
  separatePatient: true,
  addMeasurements: true,
  removeMeasurement: true,
  saveNote: true,
  saveAgreement: true,
  intakePdfHref: true,
  notices: true,
  sending: true,
  prepareMessage: true,
  sendNow: true,
  markNotice: true,
  recentAccess: true,
};

/**
 * Os métodos só nascem com a sessão já conferida, em cada chamada. Não existe caminho para chamar um sem passar
 * por aqui, e o id da sessão, que a trilha pede, só sai daqui.
 */
export function guardStaff(
  deps: Pick<Dependencies, "unitOfWork" | "clock" | "tokens">,
  session: StaffSession,
  policy: AccessPolicy,
  build: (current: StaffSessionRecord) => GuardedGateway,
): GuardedGateway {
  const protect =
    (name: keyof GuardedGateway) =>
    async (...input: unknown[]): Promise<unknown> => {
      const methods = build(await requireStaff(deps, session, policy));
      return Reflect.apply(methods[name], methods, input);
    };
  const names = Object.keys(GUARDED) as (keyof GuardedGateway)[];
  return Object.assign({}, ...names.map((name) => ({ [name]: protect(name) })));
}
