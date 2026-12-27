import { layerPath } from "./catalog";
import styles from "./stage.module.css";
import { FRAMING_QUERY } from "./framing";

interface BareStoneProps {
  /** Endereço da pasta que tem `scenes/`, terminado em barra. */
  assets?: string;
  className?: string;
}

/** A mesma pedra sem nada em cima, no fim da tarde. Uma foto só, parada: é fundo de tela de trabalho. */
export function BareStone({ assets = "/", className = "" }: BareStoneProps) {
  const picture = (orientation: "landscape" | "portrait") => assets + layerPath("empty", orientation, { poster: 1020 });
  return (
    <picture className={`${styles.stone} ${className}`}>
      <source
        media="(forced-colors: active)"
        srcSet="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=="
      />
      <source media={FRAMING_QUERY.landscape} srcSet={picture("landscape")} />
      <img src={picture("portrait")} alt="" decoding="async" />
    </picture>
  );
}
