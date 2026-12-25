/** Um quadro já comprimido, sem transparência, e quanto tempo ele fica na tela. */
export interface Still {
  file: Buffer;
  milliseconds: number;
}

const RIFF_HEADER = 12;
const IS_ANIMATION = 0x02;
const REPLACES_ALL = 0x02;

const number = (value: number, bytes: number) => {
  const buffer = Buffer.alloc(bytes);
  buffer.writeUIntLE(value, 0, bytes);
  return buffer;
};

function chunk(name: string, ...parts: Buffer[]): Buffer {
  const body = Buffer.concat(parts);
  return Buffer.concat([Buffer.from(name), number(body.length, 4), body, Buffer.alloc(body.length % 2)]);
}

/**
 * Junta imagens WebP num WebP animado, cada quadro inteiro. O codificador da biblioteca guarda só o que mudou bastante
 * entre dois quadros, e numa sombra que anda devagar isso deixa quadradinhos para trás.
 * Formato: https://developers.google.com/speed/webp/docs/riff_container
 */
export function animate(stills: readonly Still[], { width, height }: { width: number; height: number }): Buffer {
  const canvas = [number(width - 1, 3), number(height - 1, 3)];
  const frames = stills.map(({ file, milliseconds }) =>
    chunk(
      "ANMF",
      number(0, 3),
      number(0, 3),
      ...canvas,
      number(milliseconds, 3),
      number(REPLACES_ALL, 1),
      file.subarray(RIFF_HEADER),
    ),
  );
  const forever = Buffer.concat([number(0, 4), number(0, 2)]);
  return chunk(
    "RIFF",
    Buffer.from("WEBP"),
    chunk("VP8X", number(IS_ANIMATION, 4), ...canvas),
    chunk("ANIM", forever),
    ...frames,
  );
}
