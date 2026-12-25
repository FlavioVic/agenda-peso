import { Director } from "@/features/stage/director";
import type { CellPatch, Slot } from "@/features/stage/shot";
import type { StageState } from "@/features/stage/types";

const FRAME = 1000 / 60;

export interface Network {
  arrives?: (path: string) => boolean;
  fails?: (path: string) => boolean;
}

export function table({ arrives = () => true, fails = () => false }: Network = {}) {
  const held = new Map<Slot, string>();
  const baked: CellPatch[][] = [];
  const fetched: string[] = [];
  const director = new Director("portrait", {
    shelf: {
      put: (slot, path) => void held.set(slot, path),
      has: (slot, path) => held.get(slot) === path && arrives(path),
      failed: fails,
      fetch: (path) => {
        fetched.push(path);
        return Promise.resolve(new Blob());
      },
    },
    shrink: () => undefined,
    bake: (cells) => void baked.push([...cells]),
  });
  let now = 0;
  const run = (milliseconds: number) => {
    const frames = [director.frame(now)];
    const end = now + milliseconds;
    while (now < end) {
      now = Math.min(end, now + FRAME);
      frames.push(director.frame(now));
    }
    return frames.flatMap(({ shot, moving }) => (shot ? [{ ...shot, moving }] : []));
  };
  const show = (state: StageState, next: StageState | null = null) => director.show(state, next, now);
  return { director, held, baked, fetched, run, show };
}

export const last = <T>(items: T[]): T => {
  const item = items.at(-1);
  if (!item) throw new Error("Nenhum quadro.");
  return item;
};
