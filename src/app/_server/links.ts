import type { Links } from "@/application/ports";
import { paths } from "@/features/shell/paths";

/** Mudar isto desliga todo assistente que já está ligado. */
export const CONNECTOR_PATH = "/api/mcp";

/** Os que saem do produto levam o domínio. Os que a tela abre, não. */
export const createLinks = (site: string): Links => ({
  privateLink: (token) => `${site}${paths.privateLink}#${token}`,
  bookReturn: `${site}${paths.bookReturn}`,
  staffVisit: (appointmentId) => `${site}${paths.visit(appointmentId)}`,
  calendar: async () => paths.calendar,
  connector: `${site}${CONNECTOR_PATH}`,
  intakePdf: async (appointmentId) => paths.intakePdf(appointmentId),
});
