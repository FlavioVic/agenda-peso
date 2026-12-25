import { crop, type Crop, type Orientation } from "./framing";
import { CAMERA } from "./light.generated";

/** O alto do peso e o ponto mais baixo a que a sombra dele chega em alguma hora do dia, em cm sobre a mesa. */
const WEIGHT = { landscape: { top: 8.7, bottom: -2.5 }, portrait: { top: 8.2, bottom: -3 } } as const;
/** Folga abaixo da sombra, onde a faixa é alta o bastante para ter alguma. */
const ROOM = 2;
/** 44em: a mesma largura em que as telas trocam de enquadramento. */
const WIDE = 704;

const reach = (orientation: Orientation) => WEIGHT[orientation].top - WEIGHT[orientation].bottom;

/** A faixa estreita mostra o quadro do celular. Se nela o peso e a sombra não cabem, mostra o do computador, que é mais aberto. */
export function bandFraming(width: number, height: number): Orientation {
  const shown = (CAMERA.frames.portrait.spanCm * height) / width;
  return width < WIDE && shown >= reach("portrait") ? "portrait" : "landscape";
}

/** O pedaço da mesa que a faixa mostra: do alto do quadro, ou de onde for preciso para a sombra caber inteira. */
export function bandCrop(orientation: Orientation, width: number, height: number): Crop {
  const frame = CAMERA.frames[orientation];
  const tall = (frame.spanCm * frame.height) / frame.width;
  const visible = crop(orientation, width, height).height;
  const spare = visible * tall - reach(orientation);
  const end = frame.centerCm[1] + tall / 2 - WEIGHT[orientation].bottom + Math.min(ROOM, spare / 2);
  const hidden = 1 - visible;
  return crop(orientation, width, height, hidden && Math.min(1, Math.max(0, (end / tall - visible) / hidden)));
}
