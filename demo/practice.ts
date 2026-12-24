import type { Clock, Dependencies, Links, Origin } from "@/application/ports";
import { countDue } from "@/application/notices";
import { calendarFile, createPatientUseCases, openPrivateLink } from "@/application/patient-use-cases";
import { createIntakePdf, createStaffUseCases } from "@/application/staff-use-cases";
import type { Instant } from "@/domain/scheduling/types";
import { paths, type Gateways, type Path } from "@/features/shell";
import { createClinic, DEMO_ACCESS, plantClinic } from "@/fixtures";
import { calendarFile as calendar } from "@/infrastructure/calendar";
import { createMemoryBackend, type KeyValueStorage } from "@/infrastructure/memory";
import { intakeDocument as document } from "@/infrastructure/pdf";
import { describeDevice } from "@/infrastructure/security/device-name";
import { browserTotp as totp } from "./totp";

export interface PracticeOptions {
  storage: KeyValueStorage | null;
  clock?: Clock;
  /** Endereço inteiro de um caminho do produto. */
  address: (path: Path) => string;
  /** Muda quando o programa muda: o que uma versão gravou não serve à outra. */
  version: string;
}

export type Practice = ReturnType<typeof createPractice>;

const WEEK = 7 * 24 * 60 * 60 * 1000;
/** Gravada por último: quando ela muda, o consultório novo está pronto. */
export const LABEL_KEY = "agenda-peso:label";

interface Label {
  version: string;
  plantedAt: Instant;
}

/** O consultório inteiro dentro do navegador: os casos de uso do servidor sobre a memória, com pacientes fictícios. */
export function createPractice({ storage, clock, address, version }: PracticeOptions) {
  const backend = createMemoryBackend({ storage, ...(clock && { clock }) });
  const links: Links = {
    privateLink: (token) => address(`${paths.privateLink}/${token}`),
    calendar: async () => address(paths.calendar),
    intakePdf: async (appointmentId) => address(paths.intakePdf(appointmentId)),
    staffVisit: (appointmentId) => address(paths.visit(appointmentId)),
  };
  const deps: Dependencies = { ...backend.dependencies, totp, calendar, document, links };
  const origin: Origin = {
    address: "browser",
    device: describeDevice(globalThis.navigator?.userAgent ?? null),
    requestId: deps.ids.next(),
  };
  const patientSession = backend.patientSession(origin);
  const staffSession = backend.staffSession(origin);
  const policy = { requireTotp: false };
  const label = createLabel(storage);
  const gateways: Gateways = {
    patient: createPatientUseCases(deps, patientSession),
    staff: createStaffUseCases(deps, staffSession, policy),
  };

  /** O painel já nasce aberto neste aparelho. Depois de sair, a entrada pede a senha como em qualquer lugar. */
  async function open() {
    const planted = await plantClinic(deps, createClinic(deps.clock.now()));
    if (planted) await gateways.staff.signIn({ password: DEMO_ACCESS.staff.password, trustDevice: true });
  }

  async function restart() {
    await backend.restart();
    await open();
    label.write({ version, plantedAt: deps.clock.now() });
  }

  /** Agenda de semanas atrás abriria com o dia vazio, e a gravada por outra versão pode nem abrir. */
  const isFresh = (kept: Label | null) =>
    kept?.version === version && Date.parse(deps.clock.now()) - Date.parse(kept.plantedAt) < WEEK;

  let ready = isFresh(label.read()) ? open() : restart();

  return {
    gateways,
    /** Nenhuma tela pergunta nada antes disto. */
    ready: () => ready,
    restart: () => (ready = restart()),
    openLink: openPrivateLink(deps, patientSession),
    calendarFile: calendarFile(deps, patientSession),
    /** O número ao lado de "Avisos". No servidor, quem conta é o layout do painel. */
    countDue: () => deps.unitOfWork.run((repositories) => countDue(repositories, deps.clock.now())),
    intakePdf: createIntakePdf(deps, staffSession, policy),
  };
}

/** Quando e por qual versão o consultório foi gravado. Sem depósito não há o que lembrar: toda visita é a primeira. */
function createLabel(storage: KeyValueStorage | null) {
  return {
    read(): Label | null {
      try {
        return JSON.parse(storage?.getItem(LABEL_KEY) ?? "null");
      } catch {
        return null;
      }
    },
    write(label: Label) {
      try {
        storage?.setItem(LABEL_KEY, JSON.stringify(label));
      } catch {
        // Depósito cheio: a próxima visita começa do zero, e esta continua na memória.
      }
    },
  };
}
