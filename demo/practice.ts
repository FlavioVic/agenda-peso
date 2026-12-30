import type { Clock, Dependencies, Links, Origin } from "@/application/ports";
import { calendarFile, createPatientUseCases, openPrivateLink } from "@/application/patient-use-cases";
import { createIntakePdf, createPatientCopy, createStaffUseCases } from "@/application/staff-use-cases";
import { openingOn } from "@/domain/scheduling/openings";
import { slotAt } from "@/domain/scheduling/time";
import type { Instant } from "@/domain/scheduling/types";
import { paths, type Gateways, type Path } from "@/features/shell";
import { createClinic, DEMO_ACCESS, plantClinic } from "@/fixtures";
import { calendarFile as calendar } from "@/infrastructure/calendar";
import { createMemoryBackend, type KeyValueStorage } from "@/infrastructure/memory";
import { copyNames, intakeDocument as document } from "@/infrastructure/pdf";
import { zip as archive } from "@/infrastructure/zip";
import { describeDevice } from "@/infrastructure/security/device-name";
import { browserTotp as totp } from "./totp";

export interface PracticeOptions {
  storage: KeyValueStorage | null;
  clock?: Clock;
  /** Endereço inteiro de um caminho do produto. */
  address: (path: Path) => string;
  /** Endereço do link privado, quando o desta página não é o que se manda a alguém. */
  shareable?: ((path: Path) => string) | undefined;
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
export function createPractice({ storage, clock, address, shareable = address, version }: PracticeOptions) {
  const backend = createMemoryBackend({ storage, ...(clock && { clock }) });
  const links: Links = {
    privateLink: (token) => shareable(`${paths.privateLink}/${token}`),
    bookReturn: shareable(paths.bookReturn),
    calendar: async () => address(paths.calendar),
    intakePdf: async (appointmentId) => address(paths.intakePdf(appointmentId)),
    // Aqui não há servidor para um assistente chamar.
    connector: null,
    staffVisit: (appointmentId) => address(paths.visit(appointmentId)),
  };
  const deps: Dependencies = { ...backend.dependencies, totp, calendar, document, archive, links };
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
    const planted = await plantClinic(deps, clinicAt(deps.clock.now()));
    if (planted) await gateways.staff.signIn({ password: DEMO_ACCESS.staff.password, trustDevice: true });
  }

  async function restart() {
    await backend.restart();
    await open();
    label.write({ version, plantedAt: deps.clock.now() });
  }

  /** Agenda de semanas atrás abriria com o dia vazio, e a gravada por outra versão pode nem abrir. */
  async function start() {
    const kept = label.read();
    const now = deps.clock.now();
    if (kept?.version !== version || Date.parse(now) - Date.parse(kept.plantedAt) >= WEEK) return restart();
    // Gravada na sexta e reaberta no domingo: o dia estaria vazio. Mas consulta que a pessoa marcou não some por isso.
    if (!opensOn(kept.plantedAt, now) && !(await gateways.patient.appointment())) return restart();
    return open();
  }

  // Gravado estragado não abre nunca. Melhor um consultório novo do que "Tentar de novo" para sempre.
  let ready = start().catch(restart);

  return {
    gateways,
    /** Nenhuma tela pergunta nada antes disto. */
    ready: () => ready,
    restart: () => (ready = restart()),
    openLink: openPrivateLink(deps, patientSession),
    calendarFile: calendarFile(deps, patientSession),
    intakePdf: createIntakePdf(deps, staffSession, policy),
    patientCopy: createPatientCopy(deps, staffSession, policy, copyNames),
  };
}

/** Atende no dia em que é aberto pela primeira vez, domingo e feriado também, para Hoje ter o que mostrar. */
const clinicAt = (now: Instant) => createClinic(now, { opensToday: true });

function opensOn(plantedAt: Instant, now: Instant): boolean {
  const { settings, blocks, holidays } = clinicAt(plantedAt);
  const calendar = { rules: settings.rules, blocks: [...blocks, ...holidays.flatMap((year) => year.blocks)] };
  return openingOn(calendar, slotAt(now).day) !== null;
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
