import { inflateSync } from "node:zlib";

/** Lê de volta o que o motor escreveu: o bastante para conferir textos e folhas, sem um leitor de PDF completo. */
export function readPdf(bytes: Uint8Array) {
  const raw = Buffer.from(bytes).toString("latin1");
  const objects = new Map<string, { head: string; stream: string }>();
  for (const [, id = "", content = ""] of raw.matchAll(/(\d+) 0 obj\n([\s\S]*?)\nendobj/g)) {
    const [head = "", body] = content.split(/\nstream\n/);
    const packed = body?.slice(0, body.lastIndexOf("\nendstream"));
    const stream = packed === undefined ? "" : inflated(head, packed);
    objects.set(id, { head, stream });
  }
  const at = (id: string | undefined) => objects.get(id ?? "") ?? { head: "", stream: "" };
  const pages = [...objects.values()]
    .filter(({ head }) => /\/Type \/Page\b/.test(head))
    .map(({ head }) => {
      const resources = at(/\/Resources (\d+) 0 R/.exec(head)?.[1]).head;
      const fonts = new Map(
        [...resources.matchAll(/\/(F\d+) (\d+) 0 R/g)].map(([, name = "", id]) => {
          const toUnicode = /\/ToUnicode (\d+) 0 R/.exec(at(id).head)?.[1];
          return [name, glyphs(at(toUnicode).stream)] as const;
        }),
      );
      return textOf(at(/\/Contents (\d+) 0 R/.exec(head)?.[1]).stream, fonts);
    });
  return { raw, pages, text: pages.join("\n") };
}

const inflated = (head: string, packed: string) => {
  const bytes = Buffer.from(packed, "latin1");
  return (head.includes("/FlateDecode") ? inflateSync(bytes) : bytes).toString("latin1");
};

const fromHex = (hex: string) =>
  (hex.match(/.{4}/g) ?? []).map((unit) => String.fromCharCode(Number.parseInt(unit, 16))).join("");

/** Do número do desenho na fonte para a letra. O motor lista as letras em ordem, a partir do zero. */
function glyphs(map: string): string[] {
  return [...map.matchAll(/beginbfrange\n([\s\S]*?)\nendbfrange/g)].flatMap(([, range = ""]) =>
    [...range.slice(range.indexOf("[")).matchAll(/<([\da-f ]*)>/gi)].map(([, hex = ""]) =>
      fromHex(hex.replaceAll(" ", "")),
    ),
  );
}

function textOf(content: string, fonts: Map<string, string[]>): string {
  let font: string[] = [];
  let text = "";
  for (const [, name, shown] of content.matchAll(/\/(F\d+) [\d.]+ Tf|\[(<[^\]]*)\] TJ/g)) {
    if (name) font = fonts.get(name) ?? [];
    for (const [, hex = ""] of (shown ?? "").matchAll(/<([\da-f]+)>/gi)) {
      text += (hex.match(/.{4}/g) ?? []).map((glyph) => font[Number.parseInt(glyph, 16)] ?? "").join("");
    }
    if (shown) text += " ";
  }
  return text;
}
