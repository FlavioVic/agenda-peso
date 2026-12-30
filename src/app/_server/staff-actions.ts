"use server";

import type { StaffGateway } from "@/application/contracts";
import { staffGateway } from "./gateways";
import { answerThenRun } from "./later";
import { answer } from "./reply";

type Input<Method extends keyof StaffGateway> = Parameters<StaffGateway[Method]>;

/*
 * Cada função exportada aqui é um endereço que qualquer pessoa na internet pode chamar, com qualquer coisa dentro.
 * Por isso nenhuma confia no que recebe nem em quem abriu a página: o caso de uso confere os dois, em toda chamada.
 */

export async function signIn(...input: Input<"signIn">) {
  return answer("signIn", async () => (await staffGateway()).signIn(...input));
}

export async function firstAccess(...input: Input<"firstAccess">) {
  return answer("firstAccess", async () => (await staffGateway()).firstAccess(...input));
}

export async function signOut() {
  return answer("signOut", async () => (await staffGateway()).signOut());
}

export async function today(...input: Input<"today">) {
  return answer("today", async () => (await staffGateway()).today(...input));
}

export async function week(...input: Input<"week">) {
  return answer("week", async () => (await staffGateway()).week(...input));
}

export async function visit(...input: Input<"visit">) {
  return answer("visit", async () => (await staffGateway()).visit(...input));
}

export async function freeSlots(...input: Input<"freeSlots">) {
  return answer("freeSlots", async () => (await staffGateway()).freeSlots(...input));
}

export async function createAppointment(...input: Input<"createAppointment">) {
  return answerThenRun("createAppointment", async () => (await staffGateway()).createAppointment(...input));
}

export async function reschedule(...input: Input<"reschedule">) {
  return answerThenRun("reschedule", async () => (await staffGateway()).reschedule(...input));
}

export async function setStatus(...input: Input<"setStatus">) {
  return answerThenRun("setStatus", async () => (await staffGateway()).setStatus(...input));
}

export async function renewPrivateLink(...input: Input<"renewPrivateLink">) {
  return answer("renewPrivateLink", async () => (await staffGateway()).renewPrivateLink(...input));
}

export async function previewBlock(...input: Input<"previewBlock">) {
  return answer("previewBlock", async () => (await staffGateway()).previewBlock(...input));
}

export async function createBlock(...input: Input<"createBlock">) {
  return answer("createBlock", async () => (await staffGateway()).createBlock(...input));
}

export async function removeBlock(...input: Input<"removeBlock">) {
  return answer("removeBlock", async () => (await staffGateway()).removeBlock(...input));
}

export async function settings() {
  return answer("settings", async () => (await staffGateway()).settings());
}

export async function previewSettings(...input: Input<"previewSettings">) {
  return answer("previewSettings", async () => (await staffGateway()).previewSettings(...input));
}

export async function saveSettings(...input: Input<"saveSettings">) {
  return answer("saveSettings", async () => (await staffGateway()).saveSettings(...input));
}

export async function patients(...input: Input<"patients">) {
  return answer("patients", async () => (await staffGateway()).patients(...input));
}

export async function patient(...input: Input<"patient">) {
  return answer("patient", async () => (await staffGateway()).patient(...input));
}

export async function updatePatient(...input: Input<"updatePatient">) {
  return answer("updatePatient", async () => (await staffGateway()).updatePatient(...input));
}

export async function erasePatient(...input: Input<"erasePatient">) {
  return answer("erasePatient", async () => (await staffGateway()).erasePatient(...input));
}

export async function inviteBack(...input: Input<"inviteBack">) {
  return answer("inviteBack", async () => (await staffGateway()).inviteBack(...input));
}

export async function joinPatients(...input: Input<"joinPatients">) {
  return answer("joinPatients", async () => (await staffGateway()).joinPatients(...input));
}

export async function separatePatient(...input: Input<"separatePatient">) {
  return answer("separatePatient", async () => (await staffGateway()).separatePatient(...input));
}

export async function addMeasurements(...input: Input<"addMeasurements">) {
  return answer("addMeasurements", async () => (await staffGateway()).addMeasurements(...input));
}

export async function removeMeasurement(...input: Input<"removeMeasurement">) {
  return answer("removeMeasurement", async () => (await staffGateway()).removeMeasurement(...input));
}

export async function saveNote(...input: Input<"saveNote">) {
  return answer("saveNote", async () => (await staffGateway()).saveNote(...input));
}

export async function saveAgreement(...input: Input<"saveAgreement">) {
  return answer("saveAgreement", async () => (await staffGateway()).saveAgreement(...input));
}

export async function intakePdfHref(...input: Input<"intakePdfHref">) {
  return answer("intakePdfHref", async () => (await staffGateway()).intakePdfHref(...input));
}

export async function notices() {
  return answer("notices", async () => (await staffGateway()).notices());
}

export async function sending() {
  return answer("sending", async () => (await staffGateway()).sending());
}

export async function prepareMessage(...input: Input<"prepareMessage">) {
  return answer("prepareMessage", async () => (await staffGateway()).prepareMessage(...input));
}

export async function sendNow(...input: Input<"sendNow">) {
  return answerThenRun("sendNow", async () => (await staffGateway()).sendNow(...input));
}

export async function markNotice(...input: Input<"markNotice">) {
  return answer("markNotice", async () => (await staffGateway()).markNotice(...input));
}

export async function security() {
  return answer("security", async () => (await staffGateway()).security());
}

export async function beginTotp(...input: Input<"beginTotp">) {
  return answer("beginTotp", async () => (await staffGateway()).beginTotp(...input));
}

export async function confirmTotp(...input: Input<"confirmTotp">) {
  return answer("confirmTotp", async () => (await staffGateway()).confirmTotp(...input));
}

export async function disableTotp(...input: Input<"disableTotp">) {
  return answer("disableTotp", async () => (await staffGateway()).disableTotp(...input));
}

export async function endSession(...input: Input<"endSession">) {
  return answer("endSession", async () => (await staffGateway()).endSession(...input));
}

export async function endOtherSessions() {
  return answer("endOtherSessions", async () => (await staffGateway()).endOtherSessions());
}

export async function createRecoveryCodes(...input: Input<"createRecoveryCodes">) {
  return answer("createRecoveryCodes", async () => (await staffGateway()).createRecoveryCodes(...input));
}

export async function recoverPassword(...input: Input<"recoverPassword">) {
  return answer("recoverPassword", async () => (await staffGateway()).recoverPassword(...input));
}

export async function changePassword(...input: Input<"changePassword">) {
  return answer("changePassword", async () => (await staffGateway()).changePassword(...input));
}

export async function connectorRequest(...input: Input<"connectorRequest">) {
  return answer("connectorRequest", async () => (await staffGateway()).connectorRequest(...input));
}

export async function allowConnector(...input: Input<"allowConnector">) {
  return answer("allowConnector", async () => (await staffGateway()).allowConnector(...input));
}

export async function recentAccess() {
  return answer("recentAccess", async () => (await staffGateway()).recentAccess());
}
