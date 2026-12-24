import { createMemoryBackend } from "@/infrastructure/memory";
import { describeRateLimiter } from "./rate-limiter-cases";

describeRateLimiter("memória", async (clock) => createMemoryBackend({ clock }).dependencies.limiter);
