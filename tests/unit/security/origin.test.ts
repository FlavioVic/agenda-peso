import { describe, expect, it } from "vitest";
import { clientAddress } from "@/infrastructure/security/client-address";
import { describeDevice } from "@/infrastructure/security/device-name";

describe("endereço de quem pede", () => {
  const socket = "203.0.113.9";

  it("ignora o cabeçalho quando não há proxy de confiança", () => {
    expect(clientAddress({ forwardedFor: "198.51.100.1", socket, trustProxy: false })).toBe(socket);
  });

  it("com proxy, usa o último valor: os anteriores quem escreve é o próprio visitante", () => {
    const forwardedFor = "1.1.1.1, 10.0.0.1, 198.51.100.1";
    expect(clientAddress({ forwardedFor, socket, trustProxy: true })).toBe("198.51.100.1");
  });

  it.each([null, "", " , ", "não é endereço", "198.51.100.1, <script>"])(
    "com proxy e cabeçalho %s, usa o soquete",
    (forwardedFor) => {
      expect(clientAddress({ forwardedFor, socket, trustProxy: true })).toBe(socket);
    },
  );

  it("junta a rede /64 inteira no IPv6, porque uma casa só tem trilhões de endereços", () => {
    const of = (address: string) => clientAddress({ forwardedFor: null, socket: address, trustProxy: false });
    expect(of("2001:db8:1:2:aaaa::1")).toBe("2001:db8:1:2::/64");
    expect(of("2001:db8:1:2:bbbb:cccc:dddd:eeee")).toBe("2001:db8:1:2::/64");
    expect(of("2001:db8:1:3::1")).not.toBe(of("2001:db8:1:2::1"));
    expect(of("2001:db8::1")).toBe("2001:db8:0:0::/64");
    expect(of("::1")).toBe("0:0:0:0::/64");
  });

  it("IPv4 escrito como IPv6 é o mesmo IPv4", () => {
    expect(clientAddress({ forwardedFor: null, socket: "::ffff:203.0.113.9", trustProxy: false })).toBe(socket);
    expect(clientAddress({ forwardedFor: null, socket: "::ffff:cb00:7109", trustProxy: false })).toBe(socket);
  });

  it("aceita a porta que alguns proxies juntam", () => {
    expect(clientAddress({ forwardedFor: "198.51.100.1:443", socket, trustProxy: true })).toBe("198.51.100.1");
    expect(clientAddress({ forwardedFor: "[2001:db8:1:2::1]:443", socket, trustProxy: true })).toBe(
      "2001:db8:1:2::/64",
    );
  });

  it("sem endereço nenhum, todos dividem o mesmo contador", () => {
    expect(clientAddress({ forwardedFor: null, socket: null, trustProxy: false })).toBe("unknown");
  });
});

describe("nome do aparelho", () => {
  const webkit = "AppleWebKit/605.1.15 (KHTML, like Gecko)";
  const blink = "AppleWebKit/537.36 (KHTML, like Gecko)";
  it.each([
    [
      `Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) ${webkit} Version/18.5 Mobile/15E148 Safari/604.1`,
      "Safari no iPhone",
    ],
    [
      `Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) ${webkit} CriOS/140.0 Mobile/15E148 Safari/604.1`,
      "Chrome no iPhone",
    ],
    [`Mozilla/5.0 (Linux; Android 10; K) ${blink} Chrome/140.0.0.0 Mobile Safari/537.36`, "Chrome no Android"],
    [
      `Mozilla/5.0 (Linux; Android 10; K) ${blink} SamsungBrowser/28.0 Chrome/130.0.0.0 Mobile Safari/537.36`,
      "Samsung Internet no Android",
    ],
    [`Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${blink} Chrome/140.0.0.0 Safari/537.36`, "Chrome no Windows"],
    [
      `Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${blink} Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0`,
      "Edge no Windows",
    ],
    ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:142.0) Gecko/20100101 Firefox/142.0", "Firefox no Mac"],
    ["Mozilla/5.0 (X11; Linux x86_64; rv:142.0) Gecko/20100101 Firefox/142.0", "Firefox no Linux"],
    // Dentro do WhatsApp, o navegador do iPhone não diz o próprio nome.
    [`Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) ${webkit} Mobile/15E148`, "iPhone"],
    ["curl/8.5.0", "Outro aparelho"],
    ["<b>oi</b>", "Outro aparelho"],
    [null, "Outro aparelho"],
  ])("%s", (userAgent, name) => expect(describeDevice(userAgent)).toBe(name));
});
