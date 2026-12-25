import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { Instant, StaffGateway } from "@/application/contracts";
import { ClockProvider, GatewayProvider, NavigationProvider, type Path } from "@/features/shell";
import { createClinic, plantClinic } from "@/fixtures";
import { createTestClock, createWorld } from "../application/world";
import { memoryBackend } from "../application/memory-world";

/** O consultório fictício inteiro, pelos casos de uso de verdade. */
export async function openClinic(now: Instant) {
  const clock = createTestClock();
  clock.set(now);
  const world = await createWorld(memoryBackend(clock), clock);
  await plantClinic(world.deps, createClinic(now));
  const { gateway } = await world.staff();
  return { clock, gateway };
}

/** O que se lê na tela, na ordem em que se lê. */
export function show(gateway: StaffGateway, now: Instant, path: Path, screen: ReactNode) {
  const nothing = () => {};
  const navigation = {
    ...{ path, href: (to: Path) => to, push: nothing, replace: nothing, back: nothing, refresh: nothing },
    prefetch: nothing,
  };
  const html = renderToStaticMarkup(
    <ClockProvider initial={now} read={() => Date.parse(now)}>
      <GatewayProvider gateways={{ staff: gateway }}>
        <NavigationProvider navigation={navigation}>{screen}</NavigationProvider>
      </GatewayProvider>
    </ClockProvider>,
  ).replaceAll("\u00a0", " ");
  return { html, text: html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ") };
}
