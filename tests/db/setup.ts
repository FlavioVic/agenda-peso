import { sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { db } from "@/server/db/client";
import { seedDefaults } from "@/server/seed";

/** Uma segunda-feira sem feriado, com o relógio parado na sexta anterior. */
export const MONDAY = "2027-03-15";
export const NOW = new Date("2027-03-12T12:00:00Z");

export async function resetDatabase() {
  await migrate(db(), { migrationsFolder: "drizzle" });
  await db().execute(sql`truncate settings, services, working_hours, blocks, appointments, intakes, rate_limits, holiday_years`);
  await seedDefaults(NOW);
}
