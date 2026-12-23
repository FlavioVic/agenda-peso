import "./load-env";
import { closeDatabase } from "@/server/db/client";
import { seedDefaults, seedDemo } from "@/server/seed";

const demo = process.argv.includes("--demo");
if (demo && process.env.DEMO_MODE !== "true") {
  console.error("Este comando apaga todas as consultas. Ele só roda com DEMO_MODE=true.");
  process.exit(1);
}
await seedDefaults();
if (demo) await seedDemo();
await closeDatabase();
console.log(demo ? "Agenda preenchida com pacientes fictícios." : "Agenda configurada.");
