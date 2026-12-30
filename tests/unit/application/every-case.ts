import { describe, expect, it } from "vitest";
import { agendaCases } from "./cases/agenda";
import { agreementCases } from "./cases/agreement";
import { aiCases } from "./cases/ai";
import { automationCases } from "./cases/automation";
import { bookingCases } from "./cases/booking";
import { changeCases } from "./cases/change-booking";
import { connectorCases } from "./cases/connector";
import { intakeCases } from "./cases/intake";
import { patientsCases } from "./cases/patients";
import { privateLinkCases } from "./cases/private-link";
import { settingsCases } from "./cases/settings";
import { todayCases } from "./cases/today";
import { trailCases } from "./cases/trail";
import { wholeRecordCases } from "./cases/whole-record";
import { unseenErrors } from "./seen-errors";
import type { OpenWorld } from "./world";

/** Os mesmos casos na memória e no Postgres: a demonstração tem que se comportar como o produto. */
export function describeUseCases(environment: string, open: OpenWorld) {
  describe(`casos de uso: ${environment}`, () => {
    describe("marcar", () => bookingCases(open));
    describe("mudar", () => changeCases(open));
    describe("link", () => privateLinkCases(open));
    describe("anamnese", () => intakeCases(open));
    describe("agenda", () => agendaCases(open));
    describe("ajustes e bloqueios", () => settingsCases(open));
    describe("hoje", () => todayCases(open));
    describe("pacientes", () => patientsCases(open));
    describe("ficha inteira", () => wholeRecordCases(open));
    describe("combinados", () => agreementCases(open));
    describe("sozinho", () => automationCases(open));
    describe("IA", () => aiCases(open));
    describe("assistente de fora", () => connectorCases(open));
    describe("trilha", () => trailCases(open));

    it("nenhum erro do contrato ficou sem um caso acima que o provoque", () => {
      expect(unseenErrors()).toEqual([]);
    });
  });
}
