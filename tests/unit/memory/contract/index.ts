import { describe } from "vitest";
import { describeAccess } from "./access";
import { describeAgenda } from "./agenda";
import { describeNotices } from "./notices";
import { describeRecords } from "./records";
import type { OpenPractice } from "./samples";
import { describeTransactions } from "./transactions";

export { describeRateLimiter } from "./rate-limiter";

/** Os mesmos casos para qualquer implementação das portas: memória, Postgres ou a próxima. */
export function describeRepositories(name: string, open: OpenPractice) {
  describe(`repositórios: ${name}`, () => {
    describeTransactions(open);
    describeAgenda(open);
    describeRecords(open);
    describeAccess(open);
    describeNotices(open);
  });
}
