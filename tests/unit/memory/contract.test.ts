import { createMemoryBackend } from "@/infrastructure/memory";
import { describeRateLimiter, describeRepositories } from "./contract";

describeRepositories("memória", async () => createMemoryBackend().dependencies.unitOfWork);
describeRateLimiter("memória", async (clock) => createMemoryBackend({ clock }).dependencies.limiter);
