"use server";

import type { PatientGateway } from "@/application/contracts";
import { patientGateway } from "./gateways";
import { answerThenRun } from "./later";
import { answer } from "./reply";

type Input<Method extends keyof PatientGateway> = Parameters<PatientGateway[Method]>;

/*
 * Cada função exportada aqui é um endereço que qualquer pessoa na internet pode chamar, com qualquer coisa dentro.
 * Por isso nenhuma confia no que recebe nem em quem abriu a página: o caso de uso confere os dois, em toda chamada.
 */

export async function bookingOptions() {
  return answer("bookingOptions", async () => (await patientGateway()).bookingOptions());
}

export async function book(...input: Input<"book">) {
  return answerThenRun("book", async () => (await patientGateway()).book(...input));
}

export async function appointment() {
  return answer("appointment", async () => (await patientGateway()).appointment());
}

export async function rescheduleOptions() {
  return answer("rescheduleOptions", async () => (await patientGateway()).rescheduleOptions());
}

export async function reschedule(...input: Input<"reschedule">) {
  return answerThenRun("reschedule", async () => (await patientGateway()).reschedule(...input));
}

export async function cancel() {
  return answerThenRun("cancel", async () => (await patientGateway()).cancel());
}

export async function privateLink() {
  return answer("privateLink", async () => (await patientGateway()).privateLink());
}

export async function replaceLink() {
  return answer("replaceLink", async () => (await patientGateway()).replaceLink());
}

export async function calendarHref() {
  return answer("calendarHref", async () => (await patientGateway()).calendarHref());
}

export async function unlockAnswers(...input: Input<"unlockAnswers">) {
  return answer("unlockAnswers", async () => (await patientGateway()).unlockAnswers(...input));
}

export async function lockAnswers() {
  return answer("lockAnswers", async () => (await patientGateway()).lockAnswers());
}

export async function intake() {
  return answer("intake", async () => (await patientGateway()).intake());
}

export async function acceptConsent(...input: Input<"acceptConsent">) {
  return answer("acceptConsent", async () => (await patientGateway()).acceptConsent(...input));
}

export async function saveDraft(...input: Input<"saveDraft">) {
  return answer("saveDraft", async () => (await patientGateway()).saveDraft(...input));
}

export async function submitIntake(...input: Input<"submitIntake">) {
  return answerThenRun("submitIntake", async () => (await patientGateway()).submitIntake(...input));
}
