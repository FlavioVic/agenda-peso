import { type AddressInfo, createServer, type Socket } from "node:net";

export interface Received {
  from: string;
  to: string[];
  /** A mensagem inteira, como chegou. */
  raw: string;
}

/** O mínimo da RFC 5321 para receber um e-mail sem que nada saia desta máquina. */
export async function openFakeSmtp({ reject = false, mute = false }: { reject?: boolean; mute?: boolean } = {}) {
  const received: Received[] = [];
  const commands: string[] = [];
  const sockets = new Set<Socket>();
  const server = createServer((socket) => {
    sockets.add(socket);
    socket.on("close", () => sockets.delete(socket));
    socket.on("error", () => {});
    if (mute) return;
    let pending = "";
    let body: string | null = null;
    let envelope = { from: "", to: [] as string[] };
    const say = (line: string) => socket.write(`${line}\r\n`);

    const handle = (line: string) => {
      if (body !== null) {
        if (line !== ".") return void (body += `${line.replace(/^\./, "")}\r\n`);
        received.push({ ...envelope, raw: body });
        body = null;
        envelope = { from: "", to: [] };
        return say("250 recebido");
      }
      commands.push(line);
      const command = line.slice(0, 4).toUpperCase();
      const address = /<([^>]*)>/.exec(line)?.[1] ?? "";
      if (command === "EHLO" || command === "HELO") return say("250 local");
      if (command === "STAR") return say("502 sem criptografia aqui");
      if (command === "MAIL") envelope.from = address;
      if (command === "RCPT" && reject) return say("550 caixa não existe");
      if (command === "RCPT") envelope.to.push(address);
      if (command === "DATA") {
        body = "";
        return say("354 pode mandar");
      }
      say(command === "QUIT" ? "221 tchau" : "250 ok");
      if (command === "QUIT") socket.end();
    };

    say("220 local");
    socket.setEncoding("utf8").on("data", (chunk: string) => {
      const lines = (pending + chunk).split("\r\n");
      pending = lines.pop()!;
      lines.forEach(handle);
    });
  });
  await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready));
  return {
    url: `smtp://127.0.0.1:${(server.address() as AddressInfo).port}`,
    received,
    commands,
    close: () =>
      new Promise((closed) => {
        for (const socket of sockets) socket.destroy();
        server.close(closed);
      }),
  };
}

/** Assunto e texto como a pessoa lê, desfazendo as codificações da RFC 2047 e da 2045. */
export function readMail(raw: string) {
  const split = raw.indexOf("\r\n\r\n");
  const head = raw.slice(0, split).replace(/\r\n[ \t]+/g, " ");
  const body = raw.slice(split + 4);
  const header = (name: string) => new RegExp(`^${name}: (.*)$`, "im").exec(head)?.[1] ?? "";
  const fromQuoted = (text: string) =>
    Buffer.from(
      text.replace(/=([0-9A-F]{2})/gi, (_, hex: string) => String.fromCharCode(parseInt(hex, 16))),
      "latin1",
    ).toString("utf8");
  const words = header("Subject").replace(/\?=\s+=\?/g, "?==?");
  const subject = words.replace(/=\?utf-8\?([QB])\?([^?]*)\?=/gi, (_, encoding: string, text: string) =>
    encoding.toUpperCase() === "B"
      ? Buffer.from(text, "base64").toString("utf8")
      : fromQuoted(text.replaceAll("_", " ")),
  );
  const encoding = header("Content-Transfer-Encoding").toLowerCase();
  const text =
    encoding === "base64"
      ? Buffer.from(body, "base64").toString("utf8")
      : encoding === "quoted-printable"
        ? fromQuoted(body.replace(/=\r\n/g, ""))
        : body;
  return { subject, text: text.replace(/\r\n/g, "\n").trimEnd(), from: header("From"), to: header("To"), head };
}
