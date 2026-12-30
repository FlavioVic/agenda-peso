import type { PatientGateway, StaffGateway } from "@/application/contracts";
import { createPatientUseCases } from "@/application/patient-use-cases";
import type { Dependencies, Origin, PatientSession, Repositories, Settings, StaffSession } from "@/application/ports";
import { createStaffUseCases } from "@/application/staff-use-cases";
import { addMinutes, instantOf } from "@/domain/scheduling/time";
import type { Day, Instant, Minutes } from "@/domain/scheduling/types";
import { at, rules } from "../scheduling/sample";
import { noteErrors } from "./seen-errors";

export { at, MONDAY } from "../scheduling/sample";

/** Quarta-feira, 9h. A segunda seguinte é `MONDAY`. */
export const TODAY = "2027-03-10";
export const NOW = instantOf({ day: TODAY, start: at(9) });

export const settings: Settings = {
  rules,
  practice: {
    professionalName: "Helena Prado",
    professionalCrn: "CRN-3 00000",
    privacyContact: "privacidade@exemplo.com.br",
    city: "São Paulo",
    address: "Rua das Laranjeiras, 100",
    meetingUrl: "https://meet.example.com/consulta",
    phone: "11900000099",
  },
};

export interface TestClock {
  now(): Instant;
  set(instant: Instant): void;
  setTo(day: Day, start: Minutes): void;
  advance(minutes: Minutes): void;
}

export function createTestClock(): TestClock {
  let current = NOW;
  return {
    now: () => current,
    set: (instant) => void (current = instant),
    setTo: (day, start) => void (current = instantOf({ day, start })),
    advance: (minutes) => void (current = addMinutes(current, minutes)),
  };
}

export interface Device<Gateway, Session> {
  gateway: Gateway;
  session: Session;
}

/** O consultório inteiro, vazio e com os ajustes acima. Quem muda de um ambiente para o outro é só quem o abre. */
export interface World {
  deps: Dependencies;
  clock: TestClock;
  read<T>(work: (repositories: Repositories) => Promise<T>): Promise<T>;
  /** Cada nome é um aparelho, com o próprio endereço de rede. */
  patient(device?: string, address?: string): Device<PatientGateway, PatientSession>;
  /** Já dentro. A entrada com senha tem testes próprios. */
  staff(device?: string): Promise<Device<StaffGateway, StaffSession>>;
}

export interface Backend {
  deps: Dependencies;
  patientSession(origin: Origin, device: string): PatientSession;
  staffSession(origin: Origin, device: string): StaffSession;
}

export type OpenWorld = () => Promise<World>;

let requests = 0;
const originOf = (device: string, address: string): Origin => ({ address, device, requestId: `pedido-${++requests}` });

export async function createWorld({ deps, patientSession, staffSession }: Backend, clock: TestClock): Promise<World> {
  await deps.unitOfWork.run((repositories) => repositories.settings.save(settings));

  return {
    deps,
    clock,
    read: (work) => deps.unitOfWork.run(work),
    patient(device = "celular da Lia", address = `endereço de ${device}`) {
      const session = patientSession(originOf(device, address), device);
      return { gateway: noteErrors("paciente", createPatientUseCases(deps, session)), session };
    },
    async staff(device = "computador do consultório") {
      const session = staffSession(originOf(device, `endereço de ${device}`), device);
      if ((await session.read()).session === null) {
        const token = deps.tokens.create();
        const expiresAt = addMinutes(clock.now(), 365 * 1440);
        const hash = await deps.tokens.hash(token);
        const record = { id: deps.ids.next(), hash, use: "panel" as const, device, startedAt: clock.now() };
        await deps.unitOfWork.run(({ sessions }) => sessions.add({ ...record, expiresAt, idleUntil: null }));
        await session.keep("session", token, expiresAt);
      }
      return { gateway: noteErrors("painel", createStaffUseCases(deps, session, { requireTotp: false })), session };
    },
  };
}
