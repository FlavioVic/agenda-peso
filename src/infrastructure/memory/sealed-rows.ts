import type { Cipher, SealContext } from "@/application/ports";
import type { SealedRow } from "./state";

/** Junta os campos secretos num JSON só e cifra, preso à linha onde vai morar. */
export async function sealRow<Item extends object, Secret extends keyof Item>(
  cipher: Cipher,
  item: Item,
  secrets: readonly Secret[],
  context: SealContext,
): Promise<SealedRow<Item, Secret>> {
  const open: Partial<Item> = { ...item };
  const hidden: Partial<Item> = {};
  for (const name of secrets) {
    hidden[name] = item[name];
    delete open[name];
  }
  const sealed = await cipher.seal(JSON.stringify(hidden), context);
  return { ...(open as Omit<Item, Secret>), sealed };
}

export async function openRow<Item extends object, Secret extends keyof Item>(
  cipher: Cipher,
  { sealed, ...open }: SealedRow<Item, Secret>,
  context: SealContext,
): Promise<Item> {
  const hidden: Pick<Item, Secret> = JSON.parse(await cipher.open(sealed, context));
  return { ...open, ...hidden } as Item;
}
