import type { Links } from "@/application/ports";
import { paths } from "@/features/shell/paths";

/** Os que saem do produto levam o domínio. Os que a tela abre, não. */
export const createLinks = (site: string): Links => ({
  privateLink: (token) => `${site}${paths.privateLink}#${token}`,
  staffVisit: (appointmentId) => `${site}${paths.visit(appointmentId)}`,
  calendar: async () => paths.calendar,
  intakePdf: async (appointmentId) => paths.intakePdf(appointmentId),
});
