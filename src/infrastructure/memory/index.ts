import type { Clock, Dependencies, Origin, PatientSession, StaffSession } from "@/application/ports";
import { createLocalCipher } from "./cipher";
import { createDeviceSession } from "./device-session";
import { createLocalPasswords } from "./passwords";
import { createMemoryRateLimiter } from "./rate-limiter";
import { createMemoryMailer, type Mail, randomIds, systemClock } from "./system";
import { createTextSlot, type KeyValueStorage, type TextSlot } from "./text-slot";
import { tokenService } from "./tokens";
import { createTurns } from "./turns";
import { createMemoryUnitOfWork } from "./unit-of-work";

export { browserStorage, type KeyValueStorage } from "./text-slot";

/** O que falta para `Dependencies` depende de quem monta: endereços, arquivos e segundo fator. */
export type MemoryDependencies = Omit<Dependencies, "totp" | "document" | "archive" | "calendar" | "links">;

export interface MemoryBackend {
  dependencies: MemoryDependencies;
  sentMail: readonly Mail[];
  patientSession(origin: Origin, device?: string): PatientSession;
  staffSession(origin: Origin, device?: string): StaffSession;
  /** Vazio de novo, com chave nova, como na primeira visita. */
  restart(): Promise<void>;
}

/** Sem `storage`, nada sobrevive a fechar a página. `device` separa aparelhos nos testes. */
export function createMemoryBackend({
  storage = null,
  clock = systemClock,
}: { storage?: KeyValueStorage | null; clock?: Clock } = {}): MemoryBackend {
  const slots = new Map<string, TextSlot>();
  const slotFor = (name: string) => {
    const known = slots.get(name) ?? createTextSlot(`agenda-peso:${name}`, storage);
    slots.set(name, known);
    return known;
  };
  // Abertos desde já para `restart` alcançar também o que esta página ainda não usou.
  ["data", "key", "limits", "patient", "staff"].forEach(slotFor);
  const mailer = createMemoryMailer();
  const takeTurn = createTurns("agenda-peso", storage !== null);

  return {
    dependencies: {
      unitOfWork: createMemoryUnitOfWork(slotFor("data"), createLocalCipher(slotFor("key")), takeTurn),
      clock,
      ids: randomIds,
      tokens: tokenService,
      passwords: createLocalPasswords(),
      limiter: createMemoryRateLimiter(slotFor("limits"), clock),
      mailer,
      messenger: null,
      assistant: null,
    },
    sentMail: mailer.sent,
    patientSession: (origin, device = "patient") =>
      createDeviceSession(["link", "unlock"], { slot: slotFor(device), clock, origin }),
    staffSession: (origin, device = "staff") =>
      createDeviceSession(["session", "knownDevice"], { slot: slotFor(device), clock, origin }),
    restart: () => takeTurn(async () => slots.forEach((slot) => slot.clear())),
  };
}
