import { describeUseCases } from "../../unit/application/every-case";
import { prepareTestDatabase } from "../repositories/database";
import { openPostgresWorld } from "./postgres-world";

const database = prepareTestDatabase();
const single = database.open({ max: 1 });

// Caso de uso que pede outra conexão com a transação aberta espera por si mesmo, e aqui não termina. Com mais
// conexões o defeito só apareceria com o consultório cheio.
describeUseCases("Postgres, com uma conexão só", () => openPostgresWorld(database, single));
