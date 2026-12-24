import { describeUseCases } from "../../unit/application/every-case";
import { prepareTestDatabase } from "../repositories/database";
import { openPostgresWorld } from "./postgres-world";

const database = prepareTestDatabase();

describeUseCases("Postgres", () => openPostgresWorld(database));
