import type { PatientListItem } from "@/application/contracts";
import { foldText, patientKey, searchText } from "@/domain/patient/name";
import { compareSlots } from "@/domain/scheduling/time";

/** Quem vem antes primeiro; depois quem veio há menos tempo; por fim quem ainda não veio, por nome. */
export function byAgenda(a: PatientListItem, b: PatientListItem): number {
  if (a.next && b.next) return compareSlots(a.next, b.next);
  if (a.next || b.next) return a.next ? -1 : 1;
  const [mine, other] = [a.lastVisit ?? "", b.lastVisit ?? ""];
  if (mine !== other) return mine > other ? -1 : 1;
  return a.name.localeCompare(b.name, "pt-BR");
}

/** Já veio, e ninguém marcou a volta. */
export const isWithoutReturn = ({ next, lastVisit }: PatientListItem) => next === null && lastVisit !== null;

/**
 * A mesma chave do servidor, sem acento e com o telefone, procurada aqui: a lista inteira já chegou, e cada letra
 * responde na hora. "joel pires" acha Joel Nakamura Pires, e quem começa pelo que foi digitado vem antes.
 */
export function findPatients(patients: readonly PatientListItem[], query: string): PatientListItem[] {
  const text = searchText(query);
  const ordered = patients.toSorted(byAgenda);
  if (!text) return ordered;
  const words = text.split(" ");
  const found = ordered.flatMap((patient) => {
    const key = patientKey(patient.name, patient.phone);
    if (!words.every((word) => key.includes(word))) return [];
    return [{ patient, rank: words.filter((word) => !` ${key}`.includes(` ${word}`)).length }];
  });
  return found.toSorted((a, b) => a.rank - b.rank).map(({ patient }) => patient);
}

export interface Piece {
  text: string;
  isMatch: boolean;
}

/** O nome em pedaços, com o que foi digitado separado do resto: "jo" em "João" devolve "Jo" e "ão". */
export function matchPieces(name: string, query: string): Piece[] {
  const letters = [...name];
  // Cada letra dobrada sozinha pode virar nada (apóstrofo) ou mais de uma: o índice volta para a letra de origem.
  const origins: number[] = [];
  let folded = "";
  letters.forEach((letter, index) => {
    const plain = foldText(letter) || (/['’`™]/.test(letter) ? "" : " ");
    folded += plain;
    for (let count = 0; count < plain.length; count += 1) origins.push(index);
  });
  const matched = new Set<number>();
  for (const word of foldText(query).split(" ").filter(Boolean)) {
    const atStart = ` ${folded}`.indexOf(` ${word}`);
    const start = atStart >= 0 ? atStart : folded.indexOf(word);
    if (start < 0) continue;
    const end = origins[start + word.length - 1]!;
    // Do começo ao fim, com o apóstrofo que ninguém digita no meio.
    for (let index = origins[start]!; index <= end; index += 1) matched.add(index);
  }
  const pieces: Piece[] = [];
  letters.forEach((letter, index) => {
    const isMatch = matched.has(index);
    const last = pieces.at(-1);
    if (last?.isMatch === isMatch) last.text += letter;
    else pieces.push({ text: letter, isMatch });
  });
  return pieces;
}
