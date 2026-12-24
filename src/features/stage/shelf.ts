import type { Slot } from "./shot";

/** Cada imagem grande sobe em quatro pedaços, um por quadro, para o upload nunca custar um quadro inteiro. */
const STRIPS = 4;
const SMALL_ROWS = 512;

interface Content {
  path: string;
  image?: ImageBitmap;
  row: number;
  done: boolean;
}

interface ShelfOptions {
  read: (path: string) => Promise<Blob>;
  upload: (slot: Slot, image: ImageBitmap, row: number, rows: number) => void;
  /** Chegou imagem ou ela falhou: há trabalho para o próximo quadro. */
  wake: () => void;
}

export const readFrom = (assets: string) => async (path: string) => {
  const response = await fetch(assets + path);
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return response.blob();
};

const decode = (blob: Blob) =>
  createImageBitmap(blob, { colorSpaceConversion: "none", premultiplyAlpha: "none", imageOrientation: "none" });

/** O que está em cada lugar da memória de vídeo e o que está a caminho dela. */
export class Shelf {
  bytes = 0;
  private readonly files = new Map<string, Promise<Blob>>();
  private readonly contents = new Map<Slot, Content>();
  private readonly missing = new Set<string>();

  constructor(private readonly options: ShelfOptions) {}

  /** Traz o arquivo para perto, ainda comprimido. */
  fetch(path: string): Promise<Blob> {
    const known = this.files.get(path);
    if (known) return known;
    const file = this.options.read(path).then((blob) => {
      this.bytes += blob.size;
      return blob;
    });
    this.files.set(path, file);
    file.catch(() => this.files.delete(path));
    return file;
  }

  put(slot: Slot, path: string): void {
    if (this.contents.get(slot)?.path === path) return;
    this.missing.delete(path);
    this.contents.get(slot)?.image?.close();
    const content: Content = { path, row: 0, done: false };
    this.contents.set(slot, content);
    this.fetch(path)
      .then(decode)
      .then(
        (image) => {
          if (this.contents.get(slot) !== content) return image.close();
          content.image = image;
          this.options.wake();
        },
        () => {
          if (this.contents.get(slot) === content) this.contents.delete(slot);
          this.missing.add(path);
          this.options.wake();
        },
      );
  }

  has(slot: Slot, path: string): boolean {
    const content = this.contents.get(slot);
    return content?.path === path && content.done;
  }

  failed(path: string): boolean {
    return this.missing.has(path);
  }

  /** Sobe até `strips` pedaços. Devolve se ainda há o que subir. */
  pump(strips = 1): boolean {
    let left = strips;
    let waiting = false;
    for (const [slot, content] of this.contents) {
      while (content.image && left > 0) {
        const { image, row } = content;
        const rows = Math.min(
          image.height - row,
          image.height <= SMALL_ROWS ? image.height : Math.ceil(image.height / STRIPS),
        );
        this.options.upload(slot, image, row, rows);
        content.row += rows;
        left -= 1;
        if (content.row < image.height) continue;
        image.close();
        delete content.image;
        content.done = true;
      }
      waiting ||= Boolean(content.image);
    }
    return waiting;
  }

  /** A memória de vídeo foi perdida ou refeita. Os arquivos continuam aqui. */
  forget(): void {
    for (const content of this.contents.values()) content.image?.close();
    this.contents.clear();
  }
}
