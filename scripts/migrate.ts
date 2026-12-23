import "./load-env";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { closeDatabase, db } from "@/server/db/client";

await migrate(db(), { migrationsFolder: "drizzle" });
await closeDatabase();
console.log("Banco atualizado.");
