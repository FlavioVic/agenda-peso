import { randomBytes } from "node:crypto";
import { vi } from "vitest";
import type { Server } from "@/infrastructure/composition";
import { createValueSigner } from "@/infrastructure/security/value-signer";
import { memoryBackend } from "../application/memory-world";
import { createTestClock } from "../application/world";

const lookupKey = randomBytes(32);
const clock = createTestClock();
const { deps } = memoryBackend(clock);

/** O produto montado sobre a memória, no lugar do que lê o ambiente e abre o banco. */
export const server: Server = {
  environment: {
    isProduction: true,
    site: "https://agenda.example.com",
    isSecure: true,
    databaseUrl: "",
    keys: {
      keyring: { current: { id: "teste", bytes: randomBytes(32) }, all: [] },
      lookupKey,
      schedulerSecret: randomBytes(32),
    },
    mail: {},
    whatsapp: null,
    ai: {},
    requireTotp: false,
    setupCode: null,
    trustsProxy: true,
    showcase: null,
  },
  dependencies: deps,
  policy: { requireTotp: false },
  deviceSigner: createValueSigner(lookupKey),
  purge: vi.fn(),
  wake: () => Promise.resolve(),
  close: async () => {},
};
export { clock };

vi.mock("@/app/_server/server", () => ({ getServer: async () => server }));
vi.mock("@/infrastructure/log", async (original) => ({ ...(await original<object>()), log: vi.fn() }));
