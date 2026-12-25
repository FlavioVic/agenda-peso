import type { Slot } from "./shot";

/** Cada imagem grande sobe em quatro pedaços, um por quadro, para o upload nunca custar um quadro inteiro. */
const STRIPS = 4;
const SMALL_ROWS = 512;
/** Quanto esperar para pedir de novo o que falhou. Depois da última, só quando a mesa mudar, e com um minuto entre pedidos. */
const RETRY = [1000, 4000, 16_000];
const LAST_RETRY = 60_000;
const UNUSED = 5000;

interface Content {
  path: string;
  image?: ImageBitmap;
  row: number;
  done: boolean;
}

interface ShelfOptions {
  read: (path: string) => Promise<Blob>;
  upload: (slot: Slot, image: ImageBitmap, row: number, rows: number) => void;
  /** O desenho já compilou. Até lá nenhum lugar conta como pronto, e quem segura a tela é o pôster. */
  canDraw: () => boolean;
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
  /** Imagens já abertas, à espera de um lugar. */
  private readonly early = new Map<string, Promise<ImageBitmap>>();
  private readonly contents = new Map<Slot, Content>();
  private readonly missing = new Map<string, { times: number; until: number }>();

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

  /** Traz e já abre a imagem, antes de haver mesa onde pôr. Quem usa é o `put` seguinte. */
  open(path: string): void {
    if (this.files.has(path)) return;
    const image = this.fetch(path).then(decode);
    this.early.set(path, image);
    const drop = () => this.early.delete(path);
    // Uma imagem aberta ocupa 8 MB: se a mesa acabou abrindo em outra hora, esta não fica.
    image.then((opened) => setTimeout(() => drop() && opened.close(), UNUSED), drop);
  }

  put(slot: Slot, path: string): void {
    if (this.contents.get(slot)?.path === path || (this.missing.get(path)?.until ?? 0) > performance.now()) return;
    this.contents.get(slot)?.image?.close();
    const content: Content = { path, row: 0, done: false };
    this.contents.set(slot, content);
    const opened = this.early.get(path) ?? this.fetch(path).then(decode);
    this.early.delete(path);
    opened.then(
      (image) => {
        this.missing.delete(path);
        if (this.contents.get(slot) !== content) return image.close();
        content.image = image;
        this.options.wake();
      },
      () => {
        if (this.contents.get(slot) === content) this.contents.delete(slot);
        this.miss(path);
      },
    );
  }

  private miss(path: string): void {
    const { times, until } = this.missing.get(path) ?? { times: 0, until: 0 };
    // Dois lugares esperavam o mesmo arquivo: é uma falha só.
    if (until > performance.now()) return this.options.wake();
    const pause = RETRY[times];
    this.missing.set(path, { times: times + 1, until: performance.now() + (pause ?? LAST_RETRY) });
    this.options.wake();
    if (pause !== undefined) setTimeout(this.options.wake, pause + 1);
  }

  has(slot: Slot, path: string): boolean {
    const content = this.contents.get(slot);
    return content?.path === path && content.done && this.options.canDraw();
  }

  failed(path: string): boolean {
    return this.missing.has(path);
  }

  /** Sobe até `strips` pedaços. Devolve se é preciso voltar no próximo quadro. */
  pump(strips = 1): boolean {
    let left = strips;
    let waiting = !this.options.canDraw();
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
