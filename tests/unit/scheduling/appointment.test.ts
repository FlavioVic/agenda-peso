import { describe, expect, it } from "vitest";
import {
  canPatientCancel,
  canPatientReschedule,
  canStaffReschedule,
  changeDeadline,
  checkStatusChange,
} from "@/domain/scheduling/appointment";
import { fail, ok } from "@/domain/result";
import { type AppointmentStatus, APPOINTMENT_STATUSES } from "@/domain/scheduling/types";
import { at, MONDAY, moment, rules } from "./sample";

const visit = (status: AppointmentStatus = "confirmed", cancelledBy: "patient" | "professional" | null = null) => ({
  day: MONDAY,
  start: at(10),
  end: at(11),
  status,
  cancelledBy,
});
const DAY_BEFORE = "2027-03-14";

describe("prazo do paciente", () => {
  it("acaba exatamente 24 h antes", () => {
    expect(changeDeadline(rules, visit())).toBe(moment(DAY_BEFORE, at(10)));
    expect(canPatientCancel(rules, visit(), moment(DAY_BEFORE, at(10)))).toBe(true);
    expect(canPatientCancel(rules, visit(), "2027-03-14T13:00:00.001Z")).toBe(false);
    expect(canPatientReschedule(rules, visit(), moment(DAY_BEFORE, at(10)))).toBe(true);
    expect(canPatientReschedule(rules, visit(), moment(DAY_BEFORE, at(10, 1)))).toBe(false);
  });

  it("sem antecedência, vale até o minuto anterior ao começo", () => {
    const free = { ...rules, changeNoticeMinutes: 0 };
    expect(canPatientCancel(free, visit(), moment(MONDAY, at(9, 59)))).toBe(true);
    expect(canPatientCancel(free, visit(), moment(MONDAY, at(10)))).toBe(false);
  });

  it("não existe quando quem cancelou foi o consultório: remarcar traz a consulta de volta", () => {
    const late = moment("2027-03-20", at(10));
    expect(canPatientReschedule(rules, visit("cancelled", "professional"), late)).toBe(true);
    expect(canPatientCancel(rules, visit("cancelled", "professional"), late)).toBe(false);
  });

  it("não deixa mexer no que o próprio paciente cancelou, no que já aconteceu nem em falta", () => {
    const early = moment("2027-03-01", at(10));
    expect(canPatientReschedule(rules, visit("cancelled", "patient"), early)).toBe(false);
    expect(canPatientReschedule(rules, visit("completed"), early)).toBe(false);
    expect(canPatientReschedule(rules, visit("no_show"), early)).toBe(false);
  });
});

describe("situação da consulta, no painel", () => {
  const before = moment(MONDAY, at(9, 59));
  const during = moment(MONDAY, at(10));
  const after = moment(MONDAY, at(11));

  it.each(["completed", "no_show"] as const)("%s só depois que a consulta começa", (to) => {
    expect(checkStatusChange(visit(), to, before)).toEqual(fail("too_early"));
    expect(checkStatusChange(visit(), to, during)).toEqual(ok(null));
    expect(checkStatusChange(visit(), to, moment("2027-06-01", 0))).toEqual(ok(null));
  });

  it("cancelar vale até a consulta terminar", () => {
    expect(checkStatusChange(visit(), "cancelled", before)).toEqual(ok(null));
    expect(checkStatusChange(visit(), "cancelled", moment(MONDAY, at(10, 59)))).toEqual(ok(null));
    expect(checkStatusChange(visit(), "cancelled", after)).toEqual(fail("too_late"));
  });

  it("falta e atendida marcadas por engano voltam a confirmada quando ele quiser", () => {
    expect(checkStatusChange(visit("no_show"), "confirmed", after)).toEqual(ok(null));
    expect(checkStatusChange(visit("completed"), "confirmed", moment("2027-06-01", 0))).toEqual(ok(null));
  });

  it("cancelada não volta por aqui, porque a hora pode ter outro dono", () => {
    for (const to of ["confirmed", "completed", "no_show"] as const) {
      expect(checkStatusChange(visit("cancelled", "professional"), to, during)).toEqual(fail("too_late"));
    }
  });

  it("falta e atendida não trocam entre si nem viram canceladas sem antes voltar a confirmada", () => {
    expect(checkStatusChange(visit("completed"), "no_show", after)).toEqual(fail("too_late"));
    expect(checkStatusChange(visit("no_show"), "completed", after)).toEqual(fail("too_late"));
    expect(checkStatusChange(visit("completed"), "cancelled", during)).toEqual(fail("too_late"));
  });

  it("repetir a mesma situação não é erro: a rede pode ter engolido a primeira resposta", () => {
    for (const status of APPOINTMENT_STATUSES) {
      expect(checkStatusChange(visit(status), status, before)).toEqual(ok(null));
    }
  });

  it("remarcar vale para confirmada, falta e cancelada, nunca para atendida", () => {
    const allowed = APPOINTMENT_STATUSES.filter((status) => canStaffReschedule(visit(status)));
    expect(allowed).toEqual(["confirmed", "cancelled", "no_show"]);
  });
});
