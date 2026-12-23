import Image from "next/image";
import type { ReactNode } from "react";
import folha from "../images/folha.webp";
import pao from "../images/pao.webp";
import prato from "../images/prato.webp";
import salada from "../images/salada.webp";
import styles from "./photo-page.module.css";

const PHOTOS = { prato, folha, salada, pao };
export type PhotoName = keyof typeof PHOTOS;

interface Props {
  photo: PhotoName;
  /** Outras fotos que a mesma página vai mostrar: já ficam carregadas para a troca ser suave. */
  preload?: readonly PhotoName[];
  children: ReactNode;
}

/** Foto que some no fundo: no alto em telas estreitas, à direita nas largas. O conteúdo fica fora dela. */
export function PhotoPage({ photo, preload = [], children }: Props) {
  return (
    <>
      <Photo photo={photo} preload={preload} className={styles.photo} />
      <div className={styles.content}>{children}</div>
    </>
  );
}

/** É decoração, por isso fica fora da leitura de tela. */
export function Photo({ photo, preload = [], className }: Omit<Props, "children"> & { className?: string }) {
  return (
    <div className={`${styles.frame} ${className}`} aria-hidden="true">
      {[...new Set([photo, ...preload])].sort().map((name) => (
        <Image
          key={name}
          src={PHOTOS[name]}
          alt=""
          fill
          sizes="(max-width: 899px) 100vw, 50vw"
          placeholder="blur"
          loading="eager"
          data-active={name === photo || undefined}
        />
      ))}
    </div>
  );
}
