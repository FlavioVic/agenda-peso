import { describe, expect, test } from "vitest";
import type { PatientListItem } from "@/application/contracts";
import { findPatients, isWithoutReturn, matchPieces } from "@/features/staff/patients/find-patients";

const person = (name: string, rest: Partial<PatientListItem> = {}): PatientListItem => ({
  id: name,
  name,
  phone: "11900000001",
  next: null,
  lastVisit: null,
  calledOn: null,
  ...rest,
});
const next = (day: string, start = 600) => ({ appointmentId: day, day, start });
const names = (patients: PatientListItem[]) => patients.map(({ name }) => name);

describe("a ordem da lista", () => {
  test("quem vem antes, depois quem veio há menos tempo, depois quem ainda não veio", () => {
    const patients = [
      person("Zilda"),
      person("Álvaro"),
      person("Veio em maio", { lastVisit: "2026-05-04" }),
      person("Quinta", { next: next("2027-01-14") }),
      person("Veio em julho", { lastVisit: "2026-07-01" }),
      person("Terça à tarde", { next: next("2027-01-12", 900) }),
      person("Terça cedo", { next: next("2027-01-12", 480), lastVisit: "2026-01-05" }),
    ];
    expect(names(findPatients(patients, ""))).toEqual([
      "Terça cedo",
      "Terça à tarde",
      "Quinta",
      "Veio em julho",
      "Veio em maio",
      "Álvaro",
      "Zilda",
    ]);
  });
});

test("sem retorno é quem já veio e não tem consulta marcada", () => {
  expect(isWithoutReturn(person("Veio", { lastVisit: "2026-05-04" }))).toBe(true);
  expect(isWithoutReturn(person("Volta", { lastVisit: "2026-05-04", next: next("2027-01-14") }))).toBe(false);
  expect(isWithoutReturn(person("Nunca veio"))).toBe(false);
});

describe("a busca", () => {
  const patients = [
    person("Luciana Prado", { next: next("2027-01-12") }),
    person("Ana Beatriz D'Ávila", { phone: "21987654321" }),
    person("Joel Nakamura Pires"),
  ];
  test.each([
    ["avila", ["Ana Beatriz D'Ávila"]],
    ["JOEL PIRES", ["Joel Nakamura Pires"]],
    ["pires joel", ["Joel Nakamura Pires"]],
    ["(21) 98765-4321", ["Ana Beatriz D'Ávila"]],
    ["4321", ["Ana Beatriz D'Ávila"]],
    ["xiz", []],
    ["   ", ["Luciana Prado", "Ana Beatriz D'Ávila", "Joel Nakamura Pires"]],
  ])("%s", (query, expected) => expect(names(findPatients(patients, query))).toEqual(expected));

  test("quem começa pelo que foi digitado vem antes de quem só tem aquilo no meio, mesmo com consulta mais perto", () => {
    expect(names(findPatients(patients, "ana"))).toEqual(["Ana Beatriz D'Ávila", "Luciana Prado"]);
  });
});

describe("o que pesa dentro do nome", () => {
  const marked = (name: string, query: string) =>
    matchPieces(name, query)
      .map(({ text, isMatch }) => (isMatch ? `[${text}]` : text))
      .join("");
  test.each([
    ["João Lima", "joao", "[João] Lima"],
    ["Ana D'Ávila", "davi", "Ana [D'Ávi]la"],
    ["Joel Nakamura Pires", "pir joel", "[Joel] Nakamura [Pir]es"],
    ["Mariana Ana Reis", "ana", "Mariana [Ana] Reis"],
    ["Joel Pires", "9000", "Joel Pires"],
    ["Joel Pires", "", "Joel Pires"],
  ])("%s com %s", (name, query, expected) => expect(marked(name, query)).toBe(expected));

  test("os pedaços juntos são sempre o nome inteiro", () => {
    for (const name of ["Zé", "Åsa Ünal", "Íris D’Ávila  Sá", "👩 Bia"]) {
      expect(
        matchPieces(name, "a")
          .map(({ text }) => text)
          .join(""),
      ).toBe(name);
    }
  });
});
