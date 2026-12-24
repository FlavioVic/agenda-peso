import type { Clock, DeviceSession, Origin } from "@/application/ports";
import type { Instant } from "@/domain/scheduling/types";
import type { TextSlot } from "./text-slot";

/** Faz o papel dos cookies: guarda o segredo deste aparelho e o esquece quando vence. */
export function createDeviceSession<const Name extends string>(
  names: readonly Name[],
  { slot, clock, origin }: { slot: TextSlot; clock: Clock; origin: Origin },
): DeviceSession<Name> {
  type Kept = Partial<Record<Name, { value: string; expiresAt: Instant }>>;
  const load = (): Kept => JSON.parse(slot.read() ?? "{}");

  return {
    origin,
    async read() {
      const kept = load();
      const now = clock.now();
      const valueOf = (name: Name) => {
        const entry = kept[name];
        return entry && entry.expiresAt > now ? entry.value : null;
      };
      return Object.fromEntries(names.map((name) => [name, valueOf(name)])) as Record<Name, string | null>;
    },
    async keep(name, value, expiresAt) {
      slot.write(JSON.stringify({ ...load(), [name]: { value, expiresAt } }));
    },
    async forget(name) {
      const { [name]: _forgotten, ...others } = load();
      slot.write(JSON.stringify(others));
    },
  };
}
