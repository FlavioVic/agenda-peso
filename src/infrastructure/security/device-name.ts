/** A ordem importa: quase todo navegador também se diz Chrome ou Safari. */
const BROWSERS: [RegExp, string][] = [
  [/\bEdg(e|A|iOS)?\//, "Edge"],
  [/\b(OPR|OPiOS)\//, "Opera"],
  [/\bSamsungBrowser\//, "Samsung Internet"],
  [/\b(Firefox|FxiOS)\//, "Firefox"],
  [/\b(Chrome|CriOS)\//, "Chrome"],
  [/\bVersion\/.*\bSafari\//, "Safari"],
];
const SYSTEMS: [RegExp, string][] = [
  [/\biPhone\b/, "iPhone"],
  [/\biPad\b/, "iPad"],
  [/\bAndroid\b/, "Android"],
  [/\bWindows\b/, "Windows"],
  [/\bMacintosh\b/, "Mac"],
  [/\bLinux\b/, "Linux"],
];

/** "Safari no iPhone". Só devolve nomes desta lista, então o que o visitante escreveu nunca chega à tela. */
export function describeDevice(userAgent: string | null): string {
  const name = (list: [RegExp, string][]) => list.find(([pattern]) => pattern.test(userAgent ?? ""))?.[1];
  const browser = name(BROWSERS);
  const system = name(SYSTEMS);
  // O navegador de dentro do WhatsApp no iPhone não diz o próprio nome. Saber que é um iPhone já ajuda.
  return browser && system ? `${browser} no ${system}` : (system ?? browser ?? "Outro aparelho");
}
