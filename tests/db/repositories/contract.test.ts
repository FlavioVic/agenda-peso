import { describeRepositories } from "../../unit/memory/contract";
import { prepareTestDatabase } from "./database";

const database = prepareTestDatabase();

// Os mesmos casos que a versão em memória cumpre: o caso de uso não percebe em qual das duas está.
describeRepositories("Postgres", async () => (await database.createPractice()).unitOfWork);
