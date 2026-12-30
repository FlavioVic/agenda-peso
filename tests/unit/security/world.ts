import type { AppointmentRecord, Dependencies, Repositories } from "@/application/ports";
import { createMemoryBackend } from "@/infrastructure/memory";
import { createPasswordHasher } from "@/infrastructure/security/password-hasher";
import { tokenService } from "@/infrastructure/security/token-service";
import { createTotp } from "@/infrastructure/security/totp";
import { outerDependencies } from "../application/memory-world";
import { book } from "../memory/contract/samples";

export const PASSWORD = "tres mangas na pedra";
const START = Date.parse("2027-03-10T12:00:00.000Z");
const SECOND = 1000;
export const MINUTE = 60 * SECOND;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

export function createClock() {
  let time = START;
  return {
    now: () => new Date(time).toISOString(),
    advance: (milliseconds: number) => void (time += milliseconds),
    set: (instant: string) => void (time = Date.parse(instant)),
  };
}

type Tools = Pick<Dependencies, "unitOfWork" | "clock" | "ids" | "tokens" | "passwords" | "totp" | "limiter" | "links">;

export interface World {
  deps: Tools;
  clock: ReturnType<typeof createClock>;
  /** Cada nome é um aparelho, com os seus cookies. O mesmo endereço pode servir a vários. */
  device(name: string, address?: string): ReturnType<ReturnType<typeof createMemoryBackend>["staffSession"]>;
}

/** Repositórios da demonstração com a cifra, a senha e o segundo fator de verdade. */
export async function createWorld(): Promise<World> {
  const clock = createClock();
  const backend = createMemoryBackend({ clock });
  const deps = {
    ...backend.dependencies,
    links: outerDependencies.links,
    tokens: tokenService,
    passwords: createPasswordHasher({ cost: 2 ** 10 }),
    totp: createTotp({ lookupKey: Buffer.alloc(32, 5) }),
  };
  await deps.unitOfWork.run(async ({ account }) =>
    account.update({
      passwordHash: await deps.passwords.hash(PASSWORD),
      totpSecret: null,
      pendingTotpSecret: null,
      lastTotpStep: null,
      devicesValidFrom: new Date(START - 200 * DAY).toISOString(),
    }),
  );
  let requests = 0;
  return {
    deps,
    clock,
    device: (name, address = `endereço de ${name}`) =>
      backend.staffSession({ address, device: name, requestId: `pedido-${++requests}` }, name),
  };
}

export async function bookVisit(repositories: Repositories): Promise<AppointmentRecord> {
  const { id } = await book(repositories);
  return (await repositories.appointments.find(id))!;
}
