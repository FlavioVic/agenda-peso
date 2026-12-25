import { createReadStream, existsSync } from "node:fs";
import { createServer } from "node:http";
import { extname } from "node:path";
import { fileURLToPath } from "node:url";

const DIST = fileURLToPath(new URL("../../../demo/dist/", import.meta.url));
const PORT = Number(process.env.E2E_DEMO_PORT ?? 3400);
/** Numa subpasta, como numa hospedagem comum: caminho que começa da raiz quebra aqui, e não no dia de publicar. */
const FOLDER = "/pasta/qualquer/";
export const DEMO_URL = `http://127.0.0.1:${PORT}${FOLDER}`;

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".webp": "image/webp",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
};

/** Só entrega arquivo. A demonstração não tem servidor, e é isso que se quer provar. */
export async function serveDemo() {
  const server = createServer(({ url = "" }, response) => {
    const path = new URL(url, DEMO_URL).pathname;
    const name = path.slice(FOLDER.length) || "index.html";
    if (!path.startsWith(FOLDER) || !existsSync(DIST + name)) return void response.writeHead(404).end();
    response.writeHead(200, { "Content-Type": TYPES[extname(name)] ?? "application/octet-stream" });
    createReadStream(DIST + name).pipe(response);
  });
  await new Promise<void>((resolve) => server.listen(PORT, "127.0.0.1", resolve));
  return () => new Promise((resolve) => server.close(resolve).closeAllConnections());
}
