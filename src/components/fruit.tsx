import Image from "next/image";
import cacau from "../../public/fruits/cacau.webp";
import jambo from "../../public/fruits/jambo.webp";
import mamao from "../../public/fruits/mamao.webp";

const FRUITS = { cacau, jambo, mamao };
export type FruitName = keyof typeof FRUITS;

/** Prancha botânica. É decoração, por isso fica fora da leitura de tela. */
export function Fruit({ name, priority, active }: { name: FruitName; priority?: boolean; active?: boolean }) {
  return (
    <Image
      src={FRUITS[name]}
      alt=""
      sizes="(max-width: 860px) 100vw, 700px"
      loading={priority ? "eager" : undefined}
      data-active={active || undefined}
    />
  );
}
