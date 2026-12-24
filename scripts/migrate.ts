import { migrateDatabase } from "@/infrastructure/postgres/migrate";
import { requireEnvironment } from "./environment";

// Quem migra é o dono do banco. A aplicação entra com outro papel, tirado do endereço que ela usa.
const owner = requireEnvironment("DATABASE_OWNER_URL");
const application = decodeURIComponent(new URL(requireEnvironment("DATABASE_URL")).username);

await migrateDatabase(owner, application);
console.log("Banco em dia.");
