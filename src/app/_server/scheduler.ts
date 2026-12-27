import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import type { Environment } from "@/infrastructure/env";

const digest = (text: string) => createHash("sha256").update(text).digest();

/** O resumo iguala o tamanho dos dois lados, e a comparação leva o mesmo tempo com uma letra certa ou com todas. */
export const isScheduler = (request: Request, { keys }: Environment) =>
  timingSafeEqual(
    digest(request.headers.get("authorization") ?? ""),
    digest(`Bearer ${keys.schedulerSecret.toString("hex")}`),
  );
