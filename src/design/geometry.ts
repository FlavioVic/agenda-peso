/**
 * Desenho do símbolo, em uma grade de 64 com margem de 2.
 * Uma balança de cozinha: prato em cima, mostrador embaixo. O ponteiro é a sombra que um peso de latão faria no
 * mostrador, e marca a hora como em qualquer relógio.
 */
export const GRID = 64;

/** Arco de raio 60,25: toca o mostrador em um ponto só, (32, 16). */
export const PLATE = "M2 4H62V8A60.25 60.25 0 0 1 2 8Z";

/** Círculo de raio 24 com pé reto. O canto do pé, de raio 4, sai do triângulo 12, 16, 20. */
export const DIAL = "M20 60A4 4 0 0 1 17.6 59.2A24 24 0 1 1 46.4 59.2A4 4 0 0 1 44 60Z";

export const DIAL_CENTER = { x: 32, y: 40 } as const;

const HAND = { half: 5, length: 14 } as const;

/** Ponteiro para cima, ao meio-dia. Desenhado ao contrário do mostrador para abrir um furo nele. */
export const HAND_AT_NOON = "M27 40A5 5 0 0 0 37 40V26A5 5 0 0 0 27 26Z";

/** 13h30: o ponteiro sobe na direção do nome. */
export const RESTING_MINUTES = 810;

/** Não dá a volta: das 11h30 às 12h30 o ângulo continua crescendo, e a transição segue pelo caminho curto. */
export function handAngle(minutes: number): number {
  return minutes / 2;
}

/** O ponteiro já girado, para onde não há transformação nem máscara: PDF, ícone e arquivo solto. */
export function handPath(minutes: number): string {
  const angle = (handAngle(minutes) * Math.PI) / 180;
  const sin = Math.sin(angle);
  const cos = Math.cos(angle);
  const point = (across: number, along: number) =>
    [DIAL_CENTER.x + across * cos + along * sin, DIAL_CENTER.y + across * sin - along * cos]
      .map((value) => Number(value.toFixed(2)))
      .join(" ");
  const { half, length } = HAND;
  const turn = `A${half} ${half} 0 0 0 `;
  return `M${point(-half, 0)}${turn}${point(half, 0)}L${point(half, length)}${turn}${point(-half, length)}Z`;
}

/** Mostrador já furado, em um caminho só. */
export function dialPath(minutes: number = RESTING_MINUTES): string {
  return DIAL + handPath(minutes);
}
