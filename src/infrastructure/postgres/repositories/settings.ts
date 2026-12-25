import { asc, eq, sql } from "drizzle-orm";
import type { SettingsRepository } from "@/application/ports";
import { type KindRules, type Period, VISIT_KINDS, type VisitKind } from "@/domain/scheduling/types";
import { services, settings, workingHours } from "../schema";
import type { Scope } from "./scope";

export function createSettingsRepository({ tx, professionalId }: Scope): SettingsRepository {
  return {
    async read() {
      const [row] = await tx.select().from(settings).where(eq(settings.professionalId, professionalId));
      if (!row) throw new Error("O consultório ainda não foi configurado. Rode npm run db:seed.");
      const hours = await tx
        .select()
        .from(workingHours)
        .where(eq(workingHours.professionalId, professionalId))
        .orderBy(asc(workingHours.weekday), asc(workingHours.startMinute));
      const offered = await tx.select().from(services).where(eq(services.professionalId, professionalId));

      const { professionalId: _, professionalName, professionalCrn, privacyContact, city, ...rest } = row;
      const { address, meetingUrl, phone, revision, ...rules } = rest;
      const weekHours: Period[][] = Array.from({ length: 7 }, () => []);
      for (const { weekday, startMinute, endMinute } of hours) {
        weekHours[weekday]!.push({ start: startMinute, end: endMinute });
      }
      const rulesOf = (kind: VisitKind): KindRules => {
        const { durationMinutes, modes } = offered.find((service) => service.kind === kind)!;
        return { durationMinutes, modes };
      };
      return {
        rules: { ...rules, weekHours, kinds: { first: rulesOf("first"), return: rulesOf("return") } },
        practice: { professionalName, professionalCrn, privacyContact, city, address, meetingUrl, phone },
        revision,
      };
    },

    async save({ rules: { weekHours, kinds, ...rules }, practice }) {
      const row = { ...rules, ...practice };
      await tx
        .insert(settings)
        .values({ professionalId, ...row })
        .onConflictDoUpdate({
          target: settings.professionalId,
          set: { ...row, revision: sql`${settings.revision} + 1` },
        });
      for (const kind of VISIT_KINDS) {
        await tx
          .insert(services)
          .values({ professionalId, kind, ...kinds[kind] })
          .onConflictDoUpdate({ target: [services.professionalId, services.kind], set: kinds[kind] });
      }
      await tx.delete(workingHours).where(eq(workingHours.professionalId, professionalId));
      const hours = weekHours.flatMap((periods, weekday) =>
        periods.map(({ start, end }) => ({ professionalId, weekday, startMinute: start, endMinute: end })),
      );
      if (hours.length > 0) await tx.insert(workingHours).values(hours);
    },
  };
}
