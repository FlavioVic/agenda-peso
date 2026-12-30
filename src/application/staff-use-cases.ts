import { type AccessPolicy, createAccessUseCases, guardStaff, requireStaff } from "./access";
import { recordRefusedReads } from "./access/refused-reads";
import type { Reader } from "./access/trail";
import { createBlock, previewBlock, removeBlock } from "./agenda/blocks";
import { renewPrivateLink, reschedule, setStatus } from "./agenda/change-appointment";
import { createAppointment } from "./agenda/create-appointment";
import { recentAccess } from "./agenda/recent-access";
import { previewSettings, saveSettings, settings } from "./agenda/settings";
import { today } from "./agenda/today";
import { visit } from "./agenda/visit";
import { freeSlots, week } from "./agenda/week";
import type { StaffGateway } from "./contracts";
import { type IntakePdf, intakePdf } from "./intake/intake-pdf";
import { markNotice, notices, prepareMessage, sending, sendNow } from "./notices";
import { erasePatient } from "./patients/erase-patient";
import { inviteBack } from "./patients/invite-back";
import { joinPatients, separatePatient } from "./patients/join-patients";
import { patients } from "./patients/list";
import { addMeasurements, removeMeasurement } from "./patients/measurements";
import { patient } from "./patients/patient";
import { type CopyNames, type PatientCopy, patientCopy } from "./patients/patient-copy";
import { saveAgreement } from "./patients/save-agreement";
import { saveNote } from "./patients/save-note";
import { updatePatient } from "./patients/update-patient";
import type { Dependencies, StaffSession } from "./ports";
import { parseRequest } from "./shared/request";
import { id as idSchema } from "./shared/schemas";

/** O que o painel pode fazer. O mesmo código responde no servidor e na demonstração. */
export function createStaffUseCases(deps: Dependencies, session: StaffSession, policy: AccessPolicy): StaffGateway {
  const guarded = guardStaff(deps, session, policy, ({ id }) => {
    const reader: Reader = { actor: "professional", sessionId: id, requestId: session.origin.requestId };
    return {
      today: today(deps, reader),
      week: week(deps),
      visit: visit(deps, reader),
      freeSlots: freeSlots(deps),
      createAppointment: createAppointment(deps),
      reschedule: reschedule(deps),
      setStatus: setStatus(deps),
      renewPrivateLink: renewPrivateLink(deps, reader),
      previewBlock: previewBlock(deps),
      createBlock: createBlock(deps),
      removeBlock: removeBlock(deps),
      settings: settings(deps),
      previewSettings: previewSettings(deps),
      saveSettings: saveSettings(deps),
      patients: patients(deps),
      patient: patient(deps, reader),
      updatePatient: updatePatient(deps, reader),
      erasePatient: erasePatient(deps, reader),
      inviteBack: inviteBack(deps),
      joinPatients: joinPatients(deps, reader),
      separatePatient: separatePatient(deps, reader),
      addMeasurements: addMeasurements(deps),
      removeMeasurement: removeMeasurement(deps, reader),
      saveNote: saveNote(deps),
      saveAgreement: saveAgreement(deps),
      intakePdfHref: async (appointmentId) => deps.links.intakePdf(parseRequest(idSchema, appointmentId)),
      notices: notices(deps),
      sending: sending(deps),
      prepareMessage: prepareMessage(deps),
      sendNow: sendNow(deps),
      markNotice: markNotice(deps),
      recentAccess: recentAccess(deps),
    };
  });
  const refused = recordRefusedReads(deps, session);
  return {
    ...createAccessUseCases(deps, session, policy),
    ...guarded,
    visit: refused("intake_read", guarded.visit),
    patient: refused("patient_read", guarded.patient),
  };
}

/** Tudo sobre uma pessoa num arquivo só, com a mesma porta. */
export const createPatientCopy = (deps: Dependencies, session: StaffSession, policy: AccessPolicy, names: CopyNames) =>
  recordRefusedReads(deps, session)("patient_exported", async (patientId): Promise<PatientCopy | null> => {
    const { id } = await requireStaff(deps, session, policy);
    const reader: Reader = { actor: "professional", sessionId: id, requestId: session.origin.requestId };
    return patientCopy(deps, reader, names)(patientId);
  });

/** O PDF da anamnese, com a mesma porta do painel. Fora do contrato: quem chama é a rota do arquivo. */
export const createIntakePdf = (deps: Dependencies, session: StaffSession, policy: AccessPolicy) =>
  recordRefusedReads(deps, session)("intake_pdf", async (appointmentId): Promise<IntakePdf | null> => {
    const { id } = await requireStaff(deps, session, policy);
    const reader: Reader = { actor: "professional", sessionId: id, requestId: session.origin.requestId };
    return intakePdf(deps, reader)(appointmentId);
  });
