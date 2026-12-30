import type { Clock, Dependencies } from "@/application/ports";
import { calendarFile } from "@/infrastructure/calendar";
import { createMemoryBackend } from "@/infrastructure/memory";
import { zip } from "@/infrastructure/zip";
import { createTestClock, createWorld, type OpenWorld } from "./world";

const text = new TextEncoder();

/** O que não é banco: igual nos dois ambientes. */
export const outerDependencies: Pick<Dependencies, "archive" | "calendar" | "document" | "links" | "totp"> = {
  calendar: calendarFile,
  document: {
    render: async (input) => text.encode(JSON.stringify(input)),
    renderRecord: async (input) => text.encode(JSON.stringify(input)),
  },
  archive: zip,
  links: {
    privateLink: (token) => `https://agenda.example.com/c#${token}`,
    bookReturn: "https://agenda.example.com/marcar/retorno",
    calendar: async () => "https://agenda.example.com/consulta.ics",
    intakePdf: async (id) => `https://agenda.example.com/painel/consultas/${id}/anamnese.pdf`,
    connector: "https://agenda.example.com/api/mcp",
    staffVisit: (id) => `https://agenda.example.com/painel/consultas/${id}`,
  },
  totp: {
    createSecret: () => "",
    uri: () => "",
    verify: async () => null,
    createRecoveryCodes: () => [],
    hashRecoveryCode: async (code) => code,
  },
};

export function memoryBackend(clock: Clock) {
  const backend = createMemoryBackend({ clock });
  return { ...backend, deps: { ...backend.dependencies, ...outerDependencies } };
}

export const openMemoryWorld: OpenWorld = () => {
  const clock = createTestClock();
  return createWorld(memoryBackend(clock), clock);
};
