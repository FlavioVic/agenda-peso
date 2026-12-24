import { isIPv4, isIPv6 } from "node:net";

interface Request {
  forwardedFor: string | null;
  socket: string | null;
  /** Só com `TRUSTED_PROXY=1`. Sem proxy na frente, o cabeçalho é escrito por quem quiser fugir do limite. */
  trustProxy: boolean;
}

/** De quem é o contador de tentativas. */
export function clientAddress({ forwardedFor, socket, trustProxy }: Request): string {
  // Cada proxy acrescenta no fim. Só o último valor foi escrito pelo nosso.
  const nearest = trustProxy ? forwardedFor?.split(",").at(-1) : null;
  return normalize(nearest) ?? normalize(socket) ?? "unknown";
}

function normalize(text: string | null | undefined): string | null {
  const address = withoutPort(text?.trim() ?? "");
  if (isIPv4(address)) return address;
  if (!isIPv6(address)) return null;
  const groups = expand(address.split("%")[0]!);
  const isMapped = groups.slice(0, 5).every((group) => group === 0) && groups[5] === 0xffff;
  if (isMapped)
    return groups
      .slice(6)
      .flatMap((group) => [group >> 8, group & 255])
      .join(".");
  // O provedor entrega uma /64 inteira a cada casa: contar por endereço seria não contar.
  return `${groups
    .slice(0, 4)
    .map((group) => group.toString(16))
    .join(":")}::/64`;
}

const withoutPort = (text: string) =>
  /^\[(.+)\](:\d+)?$/.exec(text)?.[1] ?? /^(\d+(?:\.\d+){3}):\d+$/.exec(text)?.[1] ?? text;

/** Os oito grupos de um IPv6. `URL` já resolve a forma curta e o IPv4 escrito no fim. */
function expand(address: string): number[] {
  const [head = "", tail] = new URL(`http://[${address}]`).hostname.slice(1, -1).split("::");
  const parse = (side: string) => (side ? side.split(":").map((group) => Number.parseInt(group, 16)) : []);
  const left = parse(head);
  const right = parse(tail ?? "");
  return [...left, ...Array<number>(8 - left.length - right.length).fill(0), ...right];
}
