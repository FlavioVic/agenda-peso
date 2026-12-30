export interface ArchivedFile {
  name: string;
  content: Uint8Array;
}

/** Junta vários arquivos em um, que abre com dois toques em qualquer computador ou celular. */
export interface Archive {
  pack(files: ArchivedFile[]): Uint8Array;
}
