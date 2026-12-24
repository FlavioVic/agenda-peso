import type { Instrumentation } from "next";

export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { startUp } = await import("@/infrastructure/start-up");
  await startUp();
}

export const onRequestError: Instrumentation.onRequestError = async (error, _request, { routePath }) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { codeOf, log } = await import("@/infrastructure/log");
  log({ level: "error", route: routePath, status: 500, code: codeOf(error) });
};
