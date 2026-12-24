import { randomBytes, randomUUID } from "node:crypto";
import type { Clock, UnitOfWork } from "@/application/ports";
import type { Database } from "@/infrastructure/postgres";
import { createPostgresRateLimiter } from "@/infrastructure/security/postgres-rate-limiter";
import { tokenService } from "@/infrastructure/security/token-service";
import { memoryBackend } from "../../unit/application/memory-world";
import { type Backend, createTestClock, createWorld, type World } from "../../unit/application/world";
import type { TestDatabase } from "../repositories/database";

/** Do banco, tudo o que o produto guarda. Os aparelhos, o e-mail e os arquivos continuam na memória do teste. */
function postgresBackend(db: Database, unitOfWork: UnitOfWork, clock: Clock): Backend {
  const memory = memoryBackend(clock);
  const limiter = createPostgresRateLimiter(db, { clock, lookupKey: randomBytes(32) });
  const ids = { next: () => randomUUID() };
  return { ...memory, deps: { ...memory.deps, unitOfWork, limiter, ids, tokens: tokenService } };
}

/** Consultório novo a cada caso: os testes dividem o banco sem se enxergar. */
export async function openPostgresWorld(database: TestDatabase, db = database.application): Promise<World> {
  const clock = createTestClock();
  const { unitOfWork } = await database.createPractice(db);
  return createWorld(postgresBackend(db, unitOfWork, clock), clock);
}
